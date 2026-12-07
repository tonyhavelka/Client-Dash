import {
  ArrowUpRight,
  Clock,
  Heart,
  History,
  Home,
  MapPin,
  Search,
  Settings,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { SEARCH_LISTINGS } from '../data/searchCatalog.ts';
import type {
  SavedListingItem,
  SearchHistoryEntry,
  SearchMemberProfile,
  TransactionProject,
  UserRole,
} from '../types.ts';
import { formatCurrency, formatTimeAgo } from '../utils/mortgage.ts';

interface AccountPortalPageProps {
  userName: string;
  email: string;
  role: UserRole;
  searchMember: SearchMemberProfile | null;
  searchHistory: SearchHistoryEntry[];
  savedListings: SavedListingItem[];
  transaction?: TransactionProject;
  ownerSlot?: 'owner_1' | 'owner_2' | 'standard';
  onOpenHomeownerHub?: () => void;
  onOpenHomeSearch: (prefill?: { queryText?: string; locationFilter?: string }) => void;
  onOpenListingShowcase: (listingId: string) => void;
  onDeleteSearchHistory: (historyId: string) => Promise<void>;
  onOpenUserSetup?: () => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  agent: 'Managing Broker / Agent',
  buyer: 'Home Buyer / Owner Account',
  seller: 'Home Seller Account',
  lender: 'Mortgage Lender / Loan Officer',
  escrow: 'Escrow & Title Officer',
  vendor: 'Contractor / Vendor Partner',
};

export function AccountPortalPage({
  userName,
  email,
  role,
  searchMember,
  searchHistory,
  savedListings,
  transaction,
  ownerSlot = 'standard',
  onOpenHomeownerHub,
  onOpenHomeSearch,
  onOpenListingShowcase,
  onDeleteSearchHistory,
  onOpenUserSetup,
}: AccountPortalPageProps) {
  const [expandedId, setExpandedId] = useState<string | null>(
    () => searchHistory[0]?.id || null,
  );
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function handleDelete(historyId: string) {
    setDeletingId(historyId);
    try {
      await onDeleteSearchHistory(historyId);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Account Summary Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
              <UserCheck className="w-4 h-4" />
              {ROLE_LABELS[role]}
            </div>
            {(role === 'buyer' || role === 'seller') && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-[11px] font-semibold text-slate-700">
                <Users className="w-3 h-3 text-teal-700" />
                {ownerSlot === 'owner_2' ? 'Co-Owner #2 Entry' : 'Owner #1 Entry'}
              </span>
            )}
          </div>
          <h1 className="text-xl font-bold text-slate-900">{userName}</h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
            <span>{email}</span>
            {transaction?.coOwnerEmail || transaction?.coOwnerName ? (
              <span className="inline-flex items-center gap-1 text-teal-800 font-medium">
                <Users className="w-3.5 h-3.5 text-teal-700" />
                Co-Owner: {transaction.coOwnerName || transaction.coOwnerEmail}
                {transaction.householdInviteCode ? (
                  <span className="font-mono text-slate-600">
                    (Invite {transaction.householdInviteCode})
                  </span>
                ) : null}
              </span>
            ) : null}
            {searchMember?.workAddress ? (
              <span className="inline-flex items-center gap-1 text-slate-700">
                <MapPin className="w-3.5 h-3.5 text-teal-700" />
                Work Commute Hub: {searchMember.workAddress}
              </span>
            ) : null}
            {searchMember?.hasFavoriteAgent && searchMember.favoriteAgentName ? (
              <span className="text-slate-700">
                Preferred Agent: {searchMember.favoriteAgentName}
                {searchMember.favoriteAgentBrokerage
                  ? ` (${searchMember.favoriteAgentBrokerage})`
                  : ''}
              </span>
            ) : (
              <span className="text-slate-700">
                Linked Managing Agent / Broker: vitoscarnecchia@gmail.com
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenUserSetup ? (
            <button
              type="button"
              onClick={onOpenUserSetup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:border-teal-700 hover:text-teal-800 transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4 text-teal-700" />
              User Setup &amp; API Hooks
            </button>
          ) : null}
          {onOpenHomeownerHub ? (
            <button
              type="button"
              onClick={onOpenHomeownerHub}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:border-teal-700 hover:text-teal-800 transition-colors cursor-pointer"
            >
              <Home className="w-4 h-4 text-teal-700" />
              Co-Owner Hub, Dream Board &amp; Bills
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onOpenHomeSearch()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4 text-teal-300" />
            New Home Search
          </button>
        </div>
      </section>

      {/* Search History & Pulled Listings */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
              <History className="w-4 h-4" />
              Account Search History
            </div>
            <h2 className="text-base font-bold text-slate-900 mt-0.5">
              Saved Queries &amp; 4-Portal Pulled Homes (
              <span className="font-mono tabular-nums">{searchHistory.length}</span>)
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Zillow · Trulia · Homes.com · Realtor.com
          </span>
        </div>

        {searchHistory.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Search className="w-8 h-8 text-slate-400 mx-auto" />
            <h3 className="text-sm font-bold text-slate-900">
              No saved searches in your account yet
            </h3>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Run any search on the Search for Homes page while signed in — every query and the homes pulled across Zillow, Trulia, Homes.com, and Realtor.com will be delivered right here.
            </p>
            <button
              type="button"
              onClick={() => onOpenHomeSearch()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              Search for Homes
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {searchHistory.map((entry, index) => {
              const isExpanded =
                expandedId === entry.id || (expandedId === null && index === 0);
              return (
                <div key={entry.id} className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <h3 className="text-sm font-bold text-slate-900">
                          “{entry.queryText}”
                        </h3>
                        <span className="text-xs font-mono font-semibold tabular-nums text-teal-700">
                          {entry.resultCount}{' '}
                          {entry.resultCount === 1 ? 'house' : 'houses'} pulled
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-500">
                          <Clock className="w-3.5 h-3.5" />
                          {formatTimeAgo(entry.createdAt)}
                        </span>
                        <span>· {entry.priceBracketLabel}</span>
                        {entry.locationFilter ? <span>· {entry.locationFilter}</span> : null}
                        {entry.minBeds > 0 ? <span>· {entry.minBeds}+ Beds</span> : null}
                        <span>· {entry.propertyTypeFilter}</span>
                      </div>

                      {entry.aiSummary ? (
                        <p className="text-xs text-slate-600 leading-relaxed pt-0.5">
                          {entry.aiSummary}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(isExpanded ? '' : entry.id)
                        }
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:border-teal-700 cursor-pointer"
                      >
                        {isExpanded
                          ? 'Hide Houses'
                          : `View ${entry.results.length} Houses`}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onOpenHomeSearch({
                            queryText: entry.queryText,
                            locationFilter: entry.locationFilter || undefined,
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" />
                        Re-run Search
                      </button>

                      <button
                        type="button"
                        disabled={deletingId === entry.id}
                        onClick={() => void handleDelete(entry.id)}
                        aria-label="Delete saved search"
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:border-red-200 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && entry.results.length > 0 ? (
                    <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                            <th className="py-2.5 px-3.5">Property</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-3">Type</th>
                            <th className="py-2.5 px-3">Beds / Baths</th>
                            <th className="py-2.5 px-3 text-right">Living Area</th>
                            <th className="py-2.5 px-3 text-right">DOM</th>
                            <th className="py-2.5 px-3 text-right">List Price</th>
                            <th className="py-2.5 px-3">Reported By &amp; Fit</th>
                            <th className="py-2.5 px-3 text-right">Showcase</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {entry.results.map((prop) => {
                            const catalogMatch = prop.catalogListingId
                              ? SEARCH_LISTINGS.find((l) => l.id === prop.catalogListingId)
                              : undefined;
                            return (
                              <tr key={prop.id} className="hover:bg-slate-50/70">
                                <td className="py-2.5 px-3.5 max-w-[220px]">
                                  <div className="font-semibold text-slate-900 truncate">
                                    {prop.address}
                                  </div>
                                  <div className="text-[11px] text-slate-500 truncate">
                                    {prop.cityStateZip}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <span className="inline-block px-2 py-0.5 rounded border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700">
                                    {prop.status}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                                  {prop.propertyType}
                                </td>
                                <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                  {prop.beds} bd · {prop.baths} ba
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                                  {prop.sqft > 0
                                    ? `${prop.sqft.toLocaleString()} sf`
                                    : 'Lot'}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                                  {typeof prop.daysOnMarket === 'number'
                                    ? `${prop.daysOnMarket} DOM`
                                    : 'Active'}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-slate-900 whitespace-nowrap">
                                  {formatCurrency(prop.price)}
                                </td>
                                <td className="py-2.5 px-3 max-w-[200px]">
                                  <div className="text-[11px] font-semibold text-teal-700 font-mono tabular-nums">
                                    {prop.matchScorePct}% Fit ·{' '}
                                    <span className="font-sans font-normal text-slate-500">
                                      {prop.matchedHubs.join(', ')}
                                    </span>
                                  </div>
                                  {prop.fitReason ? (
                                    <div className="text-[11px] text-slate-600 truncate">
                                      {prop.fitReason}
                                    </div>
                                  ) : null}
                                </td>
                                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                  {catalogMatch ? (
                                    <button
                                      type="button"
                                      onClick={() => onOpenListingShowcase(catalogMatch.id)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 text-white text-[11px] font-medium hover:bg-slate-800 cursor-pointer"
                                    >
                                      Showcase
                                      <ArrowUpRight className="w-3 h-3" />
                                    </button>
                                  ) : (
                                    <span className="text-[11px] text-slate-400">
                                      Portal Pull
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Saved Favorites & Price Change Alerts */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Heart className="w-4 h-4 text-rose-600" />
            <h2 className="text-base font-bold text-slate-900">
              Saved Homes &amp; Price Alerts (
              <span className="font-mono tabular-nums">{savedListings.length}</span>)
            </h2>
          </div>
        </div>

        {savedListings.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">
            Save any property heart icon on Search for Homes or add notes on a Listing Showcase to track price changes here.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-6">
            {savedListings.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      {item.propertyAddress}
                    </h3>
                    {item.priceAlertEnabled ? (
                      <span className="text-[11px] font-semibold text-teal-700 shrink-0">
                        Alerts On
                      </span>
                    ) : null}
                  </div>
                  {item.notes ? (
                    <p className="text-xs text-slate-600 line-clamp-2">{item.notes}</p>
                  ) : null}
                  {typeof item.estimatedCommuteMins === 'number' ? (
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      Work commute estimate: {item.estimatedCommuteMins} min
                    </div>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenListingShowcase(item.listingId)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:border-teal-700 hover:text-teal-800 cursor-pointer"
                >
                  Open Listing Showcase
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
