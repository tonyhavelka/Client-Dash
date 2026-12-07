import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Building2,
  CalendarRange,
  Check,
  ClipboardCheck,
  Compass,
  ExternalLink,
  Globe,
  KeyRound,
  Landmark,
  LogOut,
  MailCheck,
  Scale,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import { useState } from 'react';
import { isAdminEmail } from '../firebase.ts';
import type { UserRole } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

export interface PortalEntryAuthOptions {
  ownerSlot?: 'owner_1' | 'owner_2' | 'standard';
  joinInviteCode?: string;
}

interface PortalEntryProps {
  authUser: User | null;
  initialRole?: UserRole;
  signingIn: boolean;
  errorMsg: string;
  onEnterPortal: (role: UserRole, options?: PortalEntryAuthOptions) => Promise<void>;
  onEmailPasswordAuth: (payload: {
    mode: 'signin' | 'signup';
    email: string;
    password: string;
    displayName?: string;
    role: UserRole;
    ownerSlot: 'owner_1' | 'owner_2' | 'standard';
    joinInviteCode?: string;
  }) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: (role: UserRole, options?: PortalEntryAuthOptions) => Promise<void>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenGanttPreview?: () => void;
  onOpenListingShowcase?: (listingId?: string) => void;
  onOpenHomeSearch?: () => void;
  onOpenLeadSite?: () => void;
  onOpenOpenHouseKiosk?: () => void;
  onOpenHomePage?: () => void;
}

const ROLE_CARDS: {
  role: UserRole;
  title: string;
  subtitle: string;
  icon: typeof Building2;
  capabilities: string[];
}[] = [
  {
    role: 'agent',
    title: 'Agent / Broker',
    subtitle: 'Executive Assistant, GHL Agency CRM & office ledger',
    icon: Building2,
    capabilities: [
      'AI Executive Assistant daily digest, leads, marketing & calls',
      'GoHighLevel Agency API bridge & partner account provisioning',
      'Full Buy, Sell, Loan, Escrow, Commission & AITC routing',
    ],
  },
  {
    role: 'buyer',
    title: 'Home Buyer / Owner',
    subtitle: 'Dual Co-Owner logins, Dream Board, Honey-Do & encrypted vault',
    icon: Compass,
    capabilities: [
      'Up to 2 separate Owner logins sharing repairs, bills & communications',
      'Dream Board + Pro consults (Designer, Contractor, Handyman, Architect)',
      'Sell & Buy-Next transition workflow + encrypted Lender/Escrow chat',
    ],
  },
  {
    role: 'seller',
    title: 'Home Seller',
    subtitle: 'Dual Co-Seller logins, No-Show windows & offer review',
    icon: ClipboardCheck,
    capabilities: [
      'Shared Co-Owner access for disclosures, repairs & showing alerts',
      'Set No-Show blackout windows synced to buyer showings',
      'Review bundled offers & link buying-next tasks automatically',
    ],
  },
  {
    role: 'lender',
    title: 'Lender / Loan Officer',
    subtitle: 'Free CRM/portal + encrypted borrower messaging & AUS',
    icon: Landmark,
    capabilities: [
      'Daily Executive Assistant for borrower calls & VOE follow-ups',
      'AES-256 encrypted Lender/Escrow channel & Proof of Funds vault',
      'Free portal workflow with usage-based GoHighLevel lead sync',
    ],
  },
  {
    role: 'escrow',
    title: 'Escrow & Title Officer',
    subtitle: 'ALTA title transparency, Schedule B & encrypted closing desk',
    icon: Scale,
    capabilities: [
      'Real-time closing readiness, wire prep & e-signature tracker',
      'AES-256 encrypted instructions & escrow ledger transparency',
      'Direct communication with agent, co-owners, lender & vendors',
    ],
  },
  {
    role: 'vendor',
    title: 'Contractor / Vendor',
    subtitle: 'Honey-Do 5% rev-share leads, bids & GHL/CRM workflow',
    icon: Wrench,
    capabilities: [
      'Monthly Honey-Do 5% marketing rev-share referrals & scheduling',
      'Escrow transparency draws + design/remodel consult requests',
      'Free CRM/social calendar or integrate external CRM webhooks',
    ],
  },
];

export function PortalEntry({
  authUser,
  initialRole = 'agent',
  signingIn,
  errorMsg,
  onEnterPortal,
  onEmailPasswordAuth,
  onResendVerification,
  onRefreshVerification,
  onSendPasswordReset,
  onSignOut,
  onOpenGanttPreview,
  onOpenListingShowcase,
  onOpenHomeSearch,
  onOpenLeadSite,
  onOpenOpenHouseKiosk,
  onOpenHomePage,
}: PortalEntryProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>(initialRole);
  const [authMethod, setAuthMethod] = useState<'email_password' | 'google'>('email_password');
  const [emailMode, setEmailMode] = useState<'signin' | 'signup'>('signin');
  const [ownerSlot, setOwnerSlot] = useState<'owner_1' | 'owner_2'>('owner_1');

  // Separate Owner 1 & Owner 2 credential form fields so couples/partners have distinct entry points
  const [owner1Email, setOwner1Email] = useState('');
  const [owner1Password, setOwner1Password] = useState('');
  const [owner1Name, setOwner1Name] = useState('');

  const [owner2Email, setOwner2Email] = useState('');
  const [owner2Password, setOwner2Password] = useState('');
  const [owner2Name, setOwner2Name] = useState('');
  const [joinInviteCode, setJoinInviteCode] = useState('');

  const [noticeMsg, setNoticeMsg] = useState('');

  const activeCard = ROLE_CARDS.find((c) => c.role === selectedRole) || ROLE_CARDS[0];
  const isDualOwnerRole = selectedRole === 'buyer' || selectedRole === 'seller';
  const effectiveOwnerSlot: 'owner_1' | 'owner_2' | 'standard' = isDualOwnerRole
    ? ownerSlot
    : 'standard';

  const isNonAdminAgent =
    Boolean(authUser) && !isAdminEmail(authUser?.email) && selectedRole === 'agent';
  const isUnverifiedUser = Boolean(authUser && !authUser.emailVerified);

  const activeEmail = isDualOwnerRole && ownerSlot === 'owner_2' ? owner2Email : owner1Email;
  const activePassword =
    isDualOwnerRole && ownerSlot === 'owner_2' ? owner2Password : owner1Password;
  const activeName = isDualOwnerRole && ownerSlot === 'owner_2' ? owner2Name : owner1Name;

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNoticeMsg('');
    if (!activeEmail.trim() || !activePassword) return;
    await onEmailPasswordAuth({
      mode: emailMode,
      email: activeEmail.trim(),
      password: activePassword,
      displayName: activeName.trim() || undefined,
      role: selectedRole,
      ownerSlot: effectiveOwnerSlot,
      joinInviteCode: effectiveOwnerSlot === 'owner_2' ? joinInviteCode.trim() : undefined,
    });
    if (emailMode === 'signup') {
      setNoticeMsg(
        `Verification link sent to ${activeEmail.trim()}. Confirm your email inbox, then click "I Verified — Continue" below.`,
      );
    }
  }

  async function handleResetPasswordClick() {
    if (!activeEmail.trim()) {
      setNoticeMsg('Enter your email address above first, then click Reset Password.');
      return;
    }
    await onSendPasswordReset(activeEmail.trim());
    setNoticeMsg(`Password reset email sent to ${activeEmail.trim()}.`);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
        {onOpenHomePage ? (
          <button
            type="button"
            onClick={onOpenHomePage}
            className="text-lg font-bold tracking-tight text-slate-900 hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Client Dash
          </button>
        ) : (
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Client Dash
          </span>
        )}

        <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-slate-600">
          {onOpenHomeSearch ? (
            <button
              type="button"
              onClick={onOpenHomeSearch}
              className="inline-flex items-center gap-1.5 text-teal-700 font-semibold hover:text-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              Search for Homes
            </button>
          ) : null}
          {ROLE_CARDS.map((card) => (
            <button
              key={card.role}
              type="button"
              onClick={() => setSelectedRole(card.role)}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedRole === card.role ? 'text-slate-900 font-semibold' : ''
              }`}
            >
              {card.title}
            </button>
          ))}
          {onOpenListingShowcase ? (
            <button
              type="button"
              onClick={() => onOpenListingShowcase('prop-1')}
              className="hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Listing Showcase
            </button>
          ) : null}
          {onOpenLeadSite ? (
            <button
              type="button"
              onClick={onOpenLeadSite}
              className="hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              LeadSite
            </button>
          ) : null}
          {onOpenOpenHouseKiosk ? (
            <button
              type="button"
              onClick={onOpenOpenHouseKiosk}
              className="hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open House
            </button>
          ) : null}
          {onOpenGanttPreview ? (
            <button
              type="button"
              onClick={onOpenGanttPreview}
              className="hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Process Gantt
            </button>
          ) : null}
        </nav>

        <button
          type="button"
          disabled={signingIn || isNonAdminAgent}
          onClick={() =>
            void onEnterPortal(selectedRole, {
              ownerSlot: effectiveOwnerSlot,
              joinInviteCode: effectiveOwnerSlot === 'owner_2' ? joinInviteCode.trim() : undefined,
            })
          }
          className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          {signingIn
            ? 'Connecting...'
            : authUser
              ? 'Open Workspace'
              : 'Google Sign-In'}
        </button>
      </header>

      {/* Balanced Two-Column Portal Entry */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left 7 Cols: Editorial Value Prop + 6 Role Portal Selector */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-teal-700">
              Client-First REUX · Dual Co-Owner Accounts · Buy · Sell · Loan · Escrow · Home Life
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 mt-2 tracking-tight [text-wrap:balance]">
              Executive Assistant &amp; Unified Portal for Every Party in the Deal
            </h1>
            <p className="text-sm sm:text-base text-slate-600 mt-3 max-w-2xl leading-relaxed">
              Home Buyers &amp; Sellers can set up to two separate login/password entry points for partners or spouses sharing repairs, Dream Boards, annual cost reviews, Honey-Do contractors, and encrypted Lender/Escrow channels.
            </p>
            {onOpenHomeSearch || onOpenGanttPreview || onOpenListingShowcase || onOpenLeadSite || onOpenOpenHouseKiosk ? (
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                {onOpenHomeSearch ? (
                  <button
                    type="button"
                    onClick={onOpenHomeSearch}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Search className="w-3.5 h-3.5" />
                    Search for Homes
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : null}
                {onOpenLeadSite ? (
                  <button
                    type="button"
                    onClick={onOpenLeadSite}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-teal-700 bg-teal-50/70 text-xs font-semibold text-teal-800 hover:bg-teal-100/70 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Globe className="w-3.5 h-3.5 text-teal-700" />
                    Public LeadSite
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : null}
                {onOpenOpenHouseKiosk ? (
                  <button
                    type="button"
                    onClick={onOpenOpenHouseKiosk}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-teal-700 hover:text-teal-700 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5 text-teal-700" />
                    Open House Kiosk
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : null}
                {onOpenListingShowcase ? (
                  <button
                    type="button"
                    onClick={() => onOpenListingShowcase('prop-1')}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-teal-700 hover:text-teal-700 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-teal-700" />
                    Listing Showcase
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : null}
                {onOpenGanttPreview ? (
                  <button
                    type="button"
                    onClick={onOpenGanttPreview}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-teal-700 hover:text-teal-700 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <CalendarRange className="w-3.5 h-3.5 text-teal-700" />
                    14-Party Gantt Blueprint
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {ROLE_CARDS.map((card) => {
              const Icon = card.icon;
              const isSelected = selectedRole === card.role;
              return (
                <button
                  key={card.role}
                  type="button"
                  onClick={() => setSelectedRole(card.role)}
                  className={`text-left p-4 sm:p-5 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'bg-white border-teal-700 ring-1 ring-teal-700'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                        <Icon
                          className={`w-4 h-4 ${isSelected ? 'text-teal-700' : 'text-slate-500'}`}
                        />
                        {card.title}
                      </span>
                      {isSelected ? (
                        <span className="text-xs font-medium text-teal-700">Selected</span>
                      ) : null}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">{card.subtitle}</p>
                  </div>

                  <ul className="space-y-1.5 text-xs text-slate-700 pt-2.5 border-t border-slate-100">
                    {card.capabilities.map((cap) => (
                      <li key={cap} className="flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 text-teal-700 mt-0.5 shrink-0" />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 5 Cols: Dual Co-Owner Login/Password + Google Sign-In Entry Card */}
        <div className="lg:col-span-5 flex flex-col">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex-1 flex flex-col justify-between">
            <div className="h-36 bg-slate-100 overflow-hidden relative">
              <ResilientImage
                src="/src/assets/images/property_craftsman_home_1795725795626.jpg"
                alt="742 Cedar Ridge Lane featured active transaction"
                className="w-full h-full object-cover"
                fallbackLabel="742 Cedar Ridge Lane"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-slate-900/25 to-transparent flex items-end p-4">
                <div className="text-white">
                  <p className="text-[11px] text-slate-200">
                    {isDualOwnerRole
                      ? 'Shared Household Workspace (Up to 2 Co-Owners)'
                      : 'Active Transaction Workspace'}
                  </p>
                  <p className="text-sm font-bold">742 Cedar Ridge Lane · Portland, OR</p>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-4 flex-1 flex flex-col justify-between">
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-medium text-teal-700">
                    Portal Entry · {activeCard.title}
                  </p>
                  <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                    {authUser
                      ? isUnverifiedUser
                        ? 'Verify Email to Enter Household Account'
                        : 'Verified Session Active'
                      : isDualOwnerRole
                        ? 'Two Co-Owner Login Entry Points'
                        : 'Sign In to Your Portal'}
                  </h2>
                </div>

                {/* Dual Co-Owner Entry Point Switcher for Buyer & Seller */}
                {isDualOwnerRole ? (
                  <div className="p-1 bg-slate-100 rounded-lg grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => setOwnerSlot('owner_1')}
                      className={`px-3 py-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        ownerSlot === 'owner_1'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <KeyRound className="w-3.5 h-3.5 text-teal-700" />
                      Owner 1 Login
                    </button>
                    <button
                      type="button"
                      onClick={() => setOwnerSlot('owner_2')}
                      className={`px-3 py-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        ownerSlot === 'owner_2'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5 text-teal-700" />
                      Owner 2 / Partner
                    </button>
                  </div>
                ) : null}

                {errorMsg ? (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
                    {errorMsg}
                  </div>
                ) : null}

                {noticeMsg ? (
                  <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900 leading-relaxed">
                    {noticeMsg}
                  </div>
                ) : null}

                {isNonAdminAgent ? (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    Managing Agent / Broker access is restricted to verified brokerage accounts. Choose Home Buyer / Owner, Home Seller, Lender, Escrow Officer, or Contractor / Vendor for self-service portal access.
                  </div>
                ) : null}

                {/* If signed in: verify email step OR open workspace card */}
                {authUser ? (
                  <div className="space-y-3">
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {authUser.displayName || authUser.email}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {authUser.email}{' '}
                          {isDualOwnerRole
                            ? `· ${ownerSlot === 'owner_2' ? 'Co-Owner 2' : 'Owner 1'}`
                            : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onSignOut()}
                        disabled={signingIn}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Switch User
                      </button>
                    </div>

                    {isDualOwnerRole && ownerSlot === 'owner_2' ? (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Partner Household Invite Code (to share Owner 1&apos;s account)
                        </label>
                        <input
                          type="text"
                          value={joinInviteCode}
                          onChange={(e) => setJoinInviteCode(e.target.value.toUpperCase())}
                          placeholder="e.g. CD-742RIDGE"
                          className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                        />
                      </div>
                    ) : null}

                    {isUnverifiedUser ? (
                      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3 text-xs text-amber-900">
                        <div className="flex items-start gap-2">
                          <MailCheck className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-semibold">Email verification required</p>
                            <p className="mt-0.5 leading-relaxed">
                              Click the verification link sent to <strong>{authUser.email}</strong> to unlock encrypted Firestore sync, then click Continue below.
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={signingIn}
                            onClick={() =>
                              void onRefreshVerification(selectedRole, {
                                ownerSlot: effectiveOwnerSlot,
                                joinInviteCode:
                                  effectiveOwnerSlot === 'owner_2'
                                    ? joinInviteCode.trim()
                                    : undefined,
                              })
                            }
                            className="px-3 py-2 rounded-lg bg-slate-900 text-white font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                          >
                            I Verified — Continue
                          </button>
                          <button
                            type="button"
                            disabled={signingIn}
                            onClick={() => {
                              void onResendVerification();
                              setNoticeMsg(`Verification email re-sent to ${authUser.email}.`);
                            }}
                            className="px-3 py-2 rounded-lg border border-amber-300 bg-white text-amber-900 font-medium hover:bg-amber-100/60 cursor-pointer"
                          >
                            Resend Email
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={signingIn || isNonAdminAgent}
                        onClick={() =>
                          void onEnterPortal(selectedRole, {
                            ownerSlot: effectiveOwnerSlot,
                            joinInviteCode:
                              effectiveOwnerSlot === 'owner_2' ? joinInviteCode.trim() : undefined,
                          })
                        }
                        className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors text-sm font-medium cursor-pointer disabled:opacity-60"
                      >
                        <span>
                          {signingIn
                            ? 'Entering Workspace...'
                            : `Enter ${activeCard.title} (${
                                effectiveOwnerSlot === 'owner_2'
                                  ? 'Co-Owner 2'
                                  : effectiveOwnerSlot === 'owner_1'
                                    ? 'Owner 1'
                                    : 'Portal'
                              })`}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {/* Auth Method Tabs: Login + Password vs Google Sign-In */}
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <div className="flex items-center gap-3 text-xs">
                        <button
                          type="button"
                          onClick={() => setAuthMethod('email_password')}
                          className={`pb-1 font-semibold border-b-2 transition-colors cursor-pointer ${
                            authMethod === 'email_password'
                              ? 'border-teal-700 text-teal-800'
                              : 'border-transparent text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          Login &amp; Password
                        </button>
                        <button
                          type="button"
                          onClick={() => setAuthMethod('google')}
                          className={`pb-1 font-semibold border-b-2 transition-colors cursor-pointer ${
                            authMethod === 'google'
                              ? 'border-teal-700 text-teal-800'
                              : 'border-transparent text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          Google Account
                        </button>
                      </div>

                      {authMethod === 'email_password' ? (
                        <button
                          type="button"
                          onClick={() =>
                            setEmailMode((m) => (m === 'signin' ? 'signup' : 'signin'))
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                        >
                          <UserPlus className="w-3 h-3" />
                          {emailMode === 'signin' ? 'Create Login' : 'Existing Login'}
                        </button>
                      ) : null}
                    </div>

                    {authMethod === 'email_password' ? (
                      <form onSubmit={handleEmailSubmit} className="space-y-3">
                        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
                          {isDualOwnerRole ? (
                            ownerSlot === 'owner_2' ? (
                              <span>
                                <strong className="text-slate-900">Co-Owner #2 Entry Point:</strong>{' '}
                                Sign in or create a separate password for your partner/spouse, then enter Owner 1&apos;s Household Invite Code to share repairs, bills, Dream Board &amp; messages.
                              </span>
                            ) : (
                              <span>
                                <strong className="text-slate-900">Owner #1 Primary Entry Point:</strong>{' '}
                                Sign in with your own email &amp; password. You can invite Co-Owner #2 inside the Homeowner Hub anytime.
                              </span>
                            )
                          ) : (
                            <span>
                              Sign in or create your verified login for {activeCard.title}.
                            </span>
                          )}
                        </div>

                        {emailMode === 'signup' ? (
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              {effectiveOwnerSlot === 'owner_2'
                                ? 'Co-Owner 2 Full Name'
                                : 'Full Name'}
                            </label>
                            <input
                              type="text"
                              required
                              value={activeName}
                              onChange={(e) =>
                                isDualOwnerRole && ownerSlot === 'owner_2'
                                  ? setOwner2Name(e.target.value)
                                  : setOwner1Name(e.target.value)
                              }
                              placeholder={
                                effectiveOwnerSlot === 'owner_2'
                                  ? 'Alex Lin-Carter'
                                  : 'Maya Lin-Carter'
                              }
                              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                            />
                          </div>
                        ) : null}

                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            {isDualOwnerRole
                              ? ownerSlot === 'owner_2'
                                ? 'Co-Owner 2 Email Login'
                                : 'Owner 1 Email Login'
                              : 'Email Login'}
                          </label>
                          <input
                            type="email"
                            required
                            value={activeEmail}
                            onChange={(e) =>
                              isDualOwnerRole && ownerSlot === 'owner_2'
                                ? setOwner2Email(e.target.value)
                                : setOwner1Email(e.target.value)
                            }
                            placeholder={
                              isDualOwnerRole && ownerSlot === 'owner_2'
                                ? 'partner@example.com'
                                : 'owner@example.com'
                            }
                            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-xs font-medium text-slate-700">
                              Password (min 6 chars)
                            </label>
                            {emailMode === 'signin' ? (
                              <button
                                type="button"
                                onClick={() => void handleResetPasswordClick()}
                                className="text-[11px] text-teal-700 hover:underline cursor-pointer"
                              >
                                Reset Password
                              </button>
                            ) : null}
                          </div>
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={activePassword}
                            onChange={(e) =>
                              isDualOwnerRole && ownerSlot === 'owner_2'
                                ? setOwner2Password(e.target.value)
                                : setOwner1Password(e.target.value)
                            }
                            placeholder="••••••••"
                            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                          />
                        </div>

                        {isDualOwnerRole && ownerSlot === 'owner_2' ? (
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Household Invite Code (from Owner 1)
                            </label>
                            <input
                              type="text"
                              value={joinInviteCode}
                              onChange={(e) => setJoinInviteCode(e.target.value.toUpperCase())}
                              placeholder="Optional now · e.g. CD-742RIDGE"
                              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                            />
                          </div>
                        ) : null}

                        <button
                          type="submit"
                          disabled={signingIn || isNonAdminAgent}
                          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors text-sm font-medium cursor-pointer disabled:opacity-60"
                        >
                          <KeyRound className="w-4 h-4" />
                          <span>
                            {signingIn
                              ? 'Authenticating...'
                              : emailMode === 'signup'
                                ? `Create ${
                                    effectiveOwnerSlot === 'owner_2'
                                      ? 'Co-Owner 2'
                                      : activeCard.title
                                  } Account`
                                : `Sign In as ${
                                    effectiveOwnerSlot === 'owner_2'
                                      ? 'Co-Owner 2'
                                      : effectiveOwnerSlot === 'owner_1'
                                        ? 'Owner 1'
                                        : activeCard.title
                                  }`}
                          </span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </form>
                    ) : (
                      <div className="space-y-3">
                        {isDualOwnerRole && ownerSlot === 'owner_2' ? (
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Household Invite Code (links Google Co-Owner #2 to Owner 1)
                            </label>
                            <input
                              type="text"
                              value={joinInviteCode}
                              onChange={(e) => setJoinInviteCode(e.target.value.toUpperCase())}
                              placeholder="e.g. CD-742RIDGE"
                              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                            />
                          </div>
                        ) : null}

                        <button
                          type="button"
                          disabled={signingIn || isNonAdminAgent}
                          onClick={() =>
                            void onEnterPortal(selectedRole, {
                              ownerSlot: effectiveOwnerSlot,
                              joinInviteCode:
                                effectiveOwnerSlot === 'owner_2'
                                  ? joinInviteCode.trim()
                                  : undefined,
                            })
                          }
                          className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors text-sm font-medium cursor-pointer disabled:opacity-60"
                        >
                          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                            <path
                              fill="#EA4335"
                              d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.2 14.7 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"
                            />
                            <path
                              fill="#34A853"
                              d="M3.3 7.3l3.2 2.4C7.4 7.5 9.5 6 12 6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.2 14.7 2.2 12 2.2 8.2 2.2 4.9 4.3 3.3 7.3z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M12 21.8c2.6 0 4.9-.9 6.5-2.4l-3-2.5c-.8.6-1.9 1-3.5 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5c1.6 3.2 5 5.5 8.8 5.5z"
                            />
                            <path
                              fill="#4285F4"
                              d="M21.4 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.4-1.1 2.5-2.1 3.3l3 2.5c1.8-1.6 3-4.1 3-8.1z"
                            />
                          </svg>
                          <span>
                            {signingIn
                              ? 'Connecting with Google...'
                              : `Continue with Google (${
                                  effectiveOwnerSlot === 'owner_2'
                                    ? 'Co-Owner 2'
                                    : activeCard.title
                                })`}
                          </span>
                          <ArrowRight className="w-4 h-4 shrink-0" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <p className="text-[11px] text-slate-500 flex items-start gap-1.5 leading-relaxed pt-2 border-t border-slate-100">
                <ShieldCheck className="w-3.5 h-3.5 text-teal-700 mt-0.5 shrink-0" />
                <span>
                  Firebase Auth + Cloud Firestore verified sessions. Both Co-Owner logins share real-time communications, repair ledgers, Dream Boards, Annual Cost Reviews &amp; Honey-Do tasks.
                </span>
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
