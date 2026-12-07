import express from 'express';
import type { Request, Response } from 'express';
import type { GoogleGenAI, Type } from '@google/genai';
import {
  OFFER_LADDER_API_SCHEMAS,
  STATE_TEMPLATE_PRESETS,
  buildIsolatedPoliteRejectionNotice,
  buildLadderStepsFromState,
  buildRatificationDistributionNotices,
  computeOfferCautionFlags,
  deriveCurrentStage,
} from '../utils/offerLadderEngine.ts';
import type {
  OfferCounterRound,
  OfferLadderWorkflow,
  OfferTemplateBaseline,
  OfferTemplateExtractedField,
} from '../types.ts';

export interface CreateOfferLadderRouterDeps {
  getGeminiClient: () => Promise<{
    ai: GoogleGenAI;
    Type: typeof Type;
  } | null>;
}

function sanitizeStr(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim();
  return cleaned ? cleaned.slice(0, maxLen) : fallback;
}

function sanitizeNum(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export function createOfferLadderRouter({ getGeminiClient }: CreateOfferLadderRouterDeps) {
  const router = express.Router();

  // Canonical OpenAPI-style API payload schemas & Firestore workflow trigger map
  router.get('/schemas', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      engine: 'Client Dash Residential Purchase Offer & Task Ladder Engine',
      schemas: OFFER_LADDER_API_SCHEMAS,
      statePresets: Object.values(STATE_TEMPLATE_PRESETS).map((p) => ({
        stateCode: p.stateCode,
        templateName: p.templateName,
        formCode: p.formCode,
        fieldCount: p.extractedFields.length,
      })),
    });
  });

  // Stage 1: Standardized Offer Template Setup & AI Field Extraction
  router.post('/extract-template', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const stateCodeRaw = sanitizeStr(body.stateCode, 12, 'CA').toUpperCase();
    const stateCode: OfferTemplateBaseline['stateCode'] =
      stateCodeRaw === 'CA' ||
      stateCodeRaw === 'OR' ||
      stateCodeRaw === 'WA' ||
      stateCodeRaw === 'TX' ||
      stateCodeRaw === 'NY' ||
      stateCodeRaw === 'FL'
        ? stateCodeRaw
        : 'Other';
    const mode = sanitizeStr(body.mode, 24, 'gemini');
    const presetKey =
      stateCode === 'CA' || stateCode === 'OR' || stateCode === 'WA' || stateCode === 'TX'
        ? stateCode
        : 'CA';
    const preset = STATE_TEMPLATE_PRESETS[presetKey];

    const templateName = sanitizeStr(body.templateName, 140, preset.templateName);
    const formCode = sanitizeStr(body.formCode, 40, preset.formCode);
    const fileName = sanitizeStr(body.fileName, 140, preset.sourceFileName);
    const rawTextSnippet = sanitizeStr(body.rawTextSnippet, 8000, '');

    if (mode === 'baseline-parser') {
      res.json({
        ok: true,
        extractionSource: 'baseline-parser',
        stateCode,
        templateName,
        formCode,
        sourceFileName: fileName,
        extractedFields: preset.extractedFields,
        baselineDefaults: {
          defaultInspectionDays: preset.defaultInspectionDays,
          defaultLoanContingencyDays: preset.defaultLoanContingencyDays,
          defaultAppraisalContingencyDays: preset.defaultAppraisalContingencyDays,
          defaultClosingDays: preset.defaultClosingDays,
          defaultEarnestPct: preset.defaultEarnestPct,
        },
      });
      return;
    }

    try {
      const gemini = await getGeminiClient();
      if (!gemini) {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings -> Secrets or use Load State Form Baseline.',
        });
        return;
      }

      const { ai, Type } = gemini;
      const prompt = [
        `Analyze the residential real estate purchase agreement template metadata and text below.`,
        `State: ${stateCode}, Form Code: ${formCode}, Template Name: ${templateName}, File Name: ${fileName}.`,
        rawTextSnippet
          ? `Agreement Text Excerpt:\n${rawTextSnippet}`
          : `No raw PDF text provided; map standard residential purchase offer clauses for ${stateCode} (${formCode}).`,
        `Extract and map 6 to 10 structured offer baseline fields covering parties (buyer names, emails), price & terms (purchase price, earnest deposit, closing date), contingencies (inspection, loan, appraisal), and statutory disclosures.`,
      ].join('\n\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a Senior Real Estate Transaction Engineer extracting structured residential purchase agreement fields. Return concise, accurate JSON matching the schema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              extractedFields: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    key: { type: Type.STRING },
                    label: { type: Type.STRING },
                    category: { type: Type.STRING },
                    sampleValue: { type: Type.STRING },
                    required: { type: Type.BOOLEAN },
                    confidencePct: { type: Type.NUMBER },
                  },
                },
              },
              baselineDefaults: {
                type: Type.OBJECT,
                properties: {
                  defaultInspectionDays: { type: Type.NUMBER },
                  defaultLoanContingencyDays: { type: Type.NUMBER },
                  defaultAppraisalContingencyDays: { type: Type.NUMBER },
                  defaultClosingDays: { type: Type.NUMBER },
                  defaultEarnestPct: { type: Type.NUMBER },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        extractedFields?: Array<{
          key?: string;
          label?: string;
          category?: string;
          sampleValue?: string;
          required?: boolean;
          confidencePct?: number;
        }>;
        baselineDefaults?: {
          defaultInspectionDays?: number;
          defaultLoanContingencyDays?: number;
          defaultAppraisalContingencyDays?: number;
          defaultClosingDays?: number;
          defaultEarnestPct?: number;
        };
      };

      const normalizedFields: OfferTemplateExtractedField[] = (
        parsed.extractedFields && parsed.extractedFields.length > 0
          ? parsed.extractedFields
          : preset.extractedFields
      )
        .slice(0, 16)
        .map((fld, idx) => {
          const catRaw = sanitizeStr(fld.category, 24, 'price_terms');
          const category: OfferTemplateExtractedField['category'] =
            catRaw === 'parties' ||
            catRaw === 'price_terms' ||
            catRaw === 'contingencies' ||
            catRaw === 'disclosures'
              ? catRaw
              : 'price_terms';
          return {
            id: `fld-ai-${Date.now().toString(36)}-${idx}`,
            key: sanitizeStr(fld.key, 60, `field_${idx + 1}`),
            label: sanitizeStr(fld.label, 90, `Agreement Field ${idx + 1}`),
            category,
            sampleValue: sanitizeStr(fld.sampleValue, 120, 'Required entry'),
            required: Boolean(fld.required ?? true),
            confidencePct: Math.min(
              100,
              Math.max(70, Math.round(Number(fld.confidencePct) || 95)),
            ),
          };
        });

      const bd = parsed.baselineDefaults || {};
      res.json({
        ok: true,
        extractionSource: 'gemini-4-hydrogen',
        stateCode,
        templateName,
        formCode,
        sourceFileName: fileName,
        extractedFields: normalizedFields,
        baselineDefaults: {
          defaultInspectionDays: Math.min(
            60,
            Math.max(0, Math.round(sanitizeNum(bd.defaultInspectionDays, preset.defaultInspectionDays))),
          ),
          defaultLoanContingencyDays: Math.min(
            60,
            Math.max(0, Math.round(sanitizeNum(bd.defaultLoanContingencyDays, preset.defaultLoanContingencyDays))),
          ),
          defaultAppraisalContingencyDays: Math.min(
            60,
            Math.max(0, Math.round(sanitizeNum(bd.defaultAppraisalContingencyDays, preset.defaultAppraisalContingencyDays))),
          ),
          defaultClosingDays: Math.min(
            180,
            Math.max(7, Math.round(sanitizeNum(bd.defaultClosingDays, preset.defaultClosingDays))),
          ),
          defaultEarnestPct: Math.min(
            20,
            Math.max(0.5, Number(sanitizeNum(bd.defaultEarnestPct, preset.defaultEarnestPct).toFixed(2))),
          ),
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gemini template extraction failed.';
      res.status(502).json({ error: msg });
    }
  });

  // Stages 2-5: Task Ladder Transition Evaluator & Payload Generator
  router.post('/evaluate-transition', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const action = sanitizeStr(body.action, 40, '');
    const actorName = sanitizeStr(body.actorName, 80, 'Transaction User');
    const offer = body.offer as OfferLadderWorkflow | undefined;
    if (!offer || !offer.id) {
      res.status(400).json({ error: 'Valid offer ladder payload is required.' });
      return;
    }

    const nowIso = new Date().toISOString();
    let nextOffer: OfferLadderWorkflow = { ...offer };
    let triggerEvent = 'offer_ladder.updated';
    const isolatedSecondaryRejections: {
      offerId: string;
      isolationChannelId: string;
      buyerAgentEmail: string;
      noticeText: string;
    }[] = [];

    if (action === 'verify_agent') {
      nextOffer.buyerAgentVerified = true;
      nextOffer.outcomeStatus = 'Agent Review';
      triggerEvent = 'stage3.buyer_agent_verified';
    } else if (action === 'notify_seller') {
      if (!nextOffer.buyerAgentVerified) {
        res.status(400).json({
          error: 'Buyer agent review verification is required before routing to Seller Comparison.',
        });
        return;
      }
      nextOffer.sellerNotificationSent = true;
      nextOffer.routedToSellerAt = nowIso;
      nextOffer.outcomeStatus = 'Seller Comparison';
      nextOffer.dispatchedNotices = [
        ...nextOffer.dispatchedNotices,
        {
          id: `ntc-sel-${Date.now().toString(36)}`,
          recipientGroup: 'Seller' as const,
          recipientName: nextOffer.sellerName,
          recipientEmail: nextOffer.sellerEmail,
          noticeType: 'Seller Offer Summary' as const,
          isolationChannelId: nextOffer.isolationChannelId,
          dispatchedAt: nowIso,
          summary: `One-click Seller Comparison Packet sent for ${nextOffer.buyerNames} ($${nextOffer.offerPrice.toLocaleString()}, ${nextOffer.financingType}).`,
        },
      ].slice(-25);
      triggerEvent = 'stage3.seller_comparison_notified';
    } else if (action === 'initiate_counter') {
      const counterInput = (body.counterInput || {}) as Record<string, unknown>;
      const round: OfferCounterRound = {
        id: `ctr-${Date.now().toString(36)}`,
        roundNumber: nextOffer.counterRounds.length + 1,
        initiatedByRole: 'listing_agent',
        counterPrice: sanitizeNum(counterInput.counterPrice, nextOffer.offerPrice + 10000),
        earnestMoney: sanitizeNum(counterInput.earnestMoney, nextOffer.earnestMoney),
        inspectionDays: Math.min(60, sanitizeNum(counterInput.inspectionDays, nextOffer.inspectionDays)),
        closingDate: sanitizeStr(counterInput.closingDate, 20, nextOffer.closingDate),
        customVerbiage: sanitizeStr(
          counterInput.customVerbiage,
          400,
          'Seller counters price and inspection window per attached addendum.',
        ),
        agentApprovedForDispatch: false,
        approvedByAgentName: '',
        buyerResponse: 'Pending',
        createdAt: nowIso,
      };
      nextOffer.counterRounds = [...nextOffer.counterRounds, round].slice(-20);
      nextOffer.outcomeStatus = 'Countering';
      triggerEvent = `stage4.counter_round_${round.roundNumber}_awaiting_agent_approval`;
    } else if (action === 'approve_counter') {
      const roundId = sanitizeStr(body.roundId, 60, '');
      nextOffer.counterRounds = nextOffer.counterRounds.map((r) =>
        r.id === roundId || (!roundId && !r.agentApprovedForDispatch)
          ? { ...r, agentApprovedForDispatch: true, approvedByAgentName: actorName }
          : r,
      );
      nextOffer.dispatchedNotices = [
        ...nextOffer.dispatchedNotices,
        {
          id: `ntc-ctr-${Date.now().toString(36)}`,
          recipientGroup: 'Buyer' as const,
          recipientName: nextOffer.buyerNames,
          recipientEmail: nextOffer.buyerEmails,
          noticeType: 'Counter-Offer Dispatch' as const,
          isolationChannelId: nextOffer.isolationChannelId,
          dispatchedAt: nowIso,
          summary: `Agent-approved counter-offer dispatched on isolated channel ${nextOffer.isolationChannelId}.`,
        },
      ].slice(-25);
      triggerEvent = 'stage4.counter_approved_and_dispatched';
    } else if (action === 'ratify_winner') {
      nextOffer.outcomeStatus = 'Ratified';
      nextOffer.ratifiedAt = nowIso;
      nextOffer.dispatchedNotices = [
        ...nextOffer.dispatchedNotices,
        ...buildRatificationDistributionNotices(nextOffer, nowIso),
      ].slice(-25);
      triggerEvent = 'stage5.offer_ratified_8_party_distribution';

      const competing = Array.isArray(body.competingOffers)
        ? (body.competingOffers as OfferLadderWorkflow[])
        : [];
      for (const comp of competing) {
        if (
          comp.id !== nextOffer.id &&
          comp.propertyAddress === nextOffer.propertyAddress &&
          comp.outcomeStatus !== 'Polite Rejection'
        ) {
          const rej = buildIsolatedPoliteRejectionNotice(comp, nowIso);
          isolatedSecondaryRejections.push({
            offerId: comp.id,
            isolationChannelId: comp.isolationChannelId,
            buyerAgentEmail: comp.buyerAgentEmail,
            noticeText: rej.noticeText,
          });
        }
      }
    }

    nextOffer.cautionFlag = computeOfferCautionFlags(nextOffer);
    nextOffer.currentStage = deriveCurrentStage(nextOffer);
    nextOffer.ladderSteps = buildLadderStepsFromState(nextOffer);
    nextOffer.triggerLog = [
      ...nextOffer.triggerLog,
      {
        id: `trg-${Date.now().toString(36)}`,
        stage: nextOffer.currentStage,
        trigger: triggerEvent,
        actor: actorName,
        timestamp: nowIso,
      },
    ].slice(-40);

    res.json({
      ok: true,
      updatedOffer: nextOffer,
      isolatedSecondaryRejections,
      firestoreTriggerEvent: triggerEvent,
    });
  });

  return router;
}
