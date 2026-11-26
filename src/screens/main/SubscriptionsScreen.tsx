import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Linking,
  Alert,
  TextInput,
  Image,
  KeyboardAvoidingView,
  Platform,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  ChevronRight,
  Check,
  ChevronDown,
  Sparkles,
  Flame,
  Megaphone,
  Phone,
  MessageCircle,
  Mail,
  X
} from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../providers/AuthProvider';
import {
  getMyPromotions,
  getWalletBalance,
  getBundleCredits,
  isCarouselAvailable,
  isBundleCarouselAvailable,
} from '../../services/promotionService';
import {
  getSubscription,
  getBenefitUsage,
  formatNaira,
  formatDateShort,
  daysLeft,
  type Subscription,
  type PlanKey,
  type BenefitUsage,
  PLANS,
  PLAN_ORDER,
} from '../../services/subscriptionService';
import {
  PLAN_DURATION_LABELS,
  type SellerPromotionSummary,
} from '../../types/promotions';



const GREEN       = '#008102';
const GRAY        = '#6B7280';
const ADMIN_PHONE = '+2348168817063';
const ADMIN_WA    = 'https://wa.me/2348168817063';

type BundleBoostTab = 'bundles' | 'boosts';
type MainTab        = 'bundles_boosts' | 'my_promotions';
type PromoTab       = 'active' | 'pending' | 'expired';

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  active:    { label: 'Active',    color: GREEN,     bg: '#DCFCE7' },
  pending:   { label: 'Pending',   color: '#D97706', bg: '#FEF3C7' },
  expired:   { label: 'Expired',   color: GRAY,      bg: '#F3F4F6' },
  rejected:  { label: 'Rejected',  color: '#DC2626', bg: '#FEE2E2' },
  cancelled: { label: 'Cancelled', color: GRAY,      bg: '#F3F4F6' },
};

const TYPE_LABELS: Record<string, string> = {
  carousel:  'Carousel',
  trending:  'Trending',
  search_ad: 'Search Ads',
  bundle:    'Bundle',
};

interface BundleCard {
  key: PlanKey;
  name: string;
  price: number;
  priceLabel?: string; // override displayed price text
  tagline: string;
  included: string[];
}

const BUNDLE_CARDS: BundleCard[] = [
  {
    key:      'starter',
    name:     'Starter',
    price:    5999,
    tagline:  'Launch your business with an easy plan to gain traction',
    included: ['1 Trending spot for 1 week', '5 Search Ads for 1 month'],
  },
  {
    key:      'grower',
    name:     'Grower',
    price:    17999,
    tagline:  'Add more fertilizer to your growth without breaking the bank',
    included: ['1 Carousel slot for 1 month', '1 Trending spot for 1 month', '5 Search Ads for 1 month'],
  },
  {
    key:      'agri_pro',
    name:     'Agri Pro',
    price:    29999,
    tagline:  'Access pro benefits and privileges',
    included: ['1 Carousel slot for 1 month', '1 Trending spot for 1 month', '15 Search Ads for 1 month', 'Verified Seller Badge'],
  },
  {
    key:        'market_leader',
    name:       'Market Leader',
    price:      59999,
    priceLabel: 'Custom quote · from ₦59,999',
    tagline:    'Crafted for market leaders to gain an edge',
    included:   ['3 Carousel slots for 1 month', '1 Trending spot for 1 month', '30 Search Ads for 1 month', 'Verified Seller Badge', '1 Push Notification Blast'],
  },
];

interface Props {
  navigation: any;
  route?: any;
}

export const SubscriptionsScreen = ({ navigation, route }: Props) => {
  const { user } = useAuth();

  const initialMain: MainTab =
    route?.params?.initialTab === 'my_promotions' ? 'my_promotions' : 'bundles_boosts';
  const initialBB: BundleBoostTab =
    route?.params?.initialTab === 'boosts' ? 'boosts' : 'bundles';

  const [mainTab, setMainTab]                        = useState<MainTab>(initialMain);
  const [bbTab, setBbTab]                            = useState<BundleBoostTab>(initialBB);
  const [promoTab, setPromoTab]                      = useState<PromoTab>('active');
  const [subscription, setSubscription]              = useState<Subscription | null>(null);
  const [walletBalance, setWallet]                   = useState(0);
  const [carouselAvailable, setCarousel]             = useState(true);
  const [bundleCarouselAvailable, setBundleCarousel] = useState(true);
  const [promotions, setPromotions]                  = useState<SellerPromotionSummary[]>([]);
  const [bundleCredits, setBundleCredits]            = useState<any[]>([]);
  const [expandedCards, setExpandedCards]            = useState<Record<string, boolean>>({});
  const [selectedPlan, setSelectedPlan]              = useState<PlanKey | null>(null);
  const [benefitUsage, setBenefitUsage]              = useState<BenefitUsage | null>(null);
  const [loading, setLoading]                        = useState(true);
  const [refreshing, setRefreshing]                  = useState(false);
  const [contactModal, setContactModal]              = useState(false);
  const [mlContacted, setMlContacted]                = useState(false);
  const [mlContactDate, setMlContactDate]            = useState<string | null>(null);
  const [mlContactLoading, setMlContactLoading]      = useState(false);
  const [waitlistModal, setWaitlistModal]            = useState<string | null>(null);
  // Bumped right after a standalone (boost) waitlist join succeeds, so the
  // Boosts tab re-checks its own state immediately instead of waiting on the
  // realtime round-trip for a row this same client just inserted.
  const [boostWaitlistRefreshKey, setBoostWaitlistRefreshKey] = useState(0);
  const [waitlistJoined, setWaitlistJoined]          = useState(false);
  const [waitlistLoading, setWaitlistLoading]        = useState(false);
  const [waitlistMethod, setWaitlistMethod]          = useState<'whatsapp' | 'phone' | 'email'>('whatsapp');
  const [waitlistInput, setWaitlistInput]            = useState('');
  // Bundle waitlist state: map of planKey → { onWaitlist, position, offerExpiresAt }
  const [bundleWaitlist, setBundleWaitlist]          = useState<Record<string, {
    onWaitlist: boolean;
    position: number | null;
    offerExpiresAt: string | null;
  }>>({});

  useFocusEffect(useCallback(() => {
    if (route?.params?.initialTab === 'my_promotions') setMainTab('my_promotions');
    if (route?.params?.initialTab === 'boosts') setBbTab('boosts');
    fetchAll();
  }, [user, route?.params]));

  const fetchAll = async (isRefresh = false) => {
    if (!user) return;
    if (isRefresh) setRefreshing(true); else setLoading(true);
    try {
      const [sub, bal, slots, bundleSlots, promos, credits, usage] = await Promise.all([
      getSubscription(user.id),
      getWalletBalance(user.id),
      isCarouselAvailable(),
      isBundleCarouselAvailable(),
      getMyPromotions(user.id),
      getBundleCredits(user.id),
      getBenefitUsage(user.id),
    ]);
    setSubscription(sub);
    setWallet(bal);
    setCarousel(slots);
    setBundleCarousel(bundleSlots);
    setPromotions(promos);
    setBundleCredits(credits);
    setBenefitUsage(usage);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Fetch Market Leader request state
  useEffect(() => {
    if (!user) return;
    const { supabase } = require('../../services/supabase');
    (async () => {
      try {
        const { data } = await supabase
          .from('market_leader_requests')
          .select('id, contacted_at')
          .eq('seller_id', user.id)
          .eq('status', 'pending')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (data) {
          setMlContacted(true);
          setMlContactDate(data.contacted_at ?? null);
        }
      } catch (e) {
        console.error('ml request fetch', e);
      }
    })();
  }, [user]);

  // Fetch bundle waitlist state when bundle carousel slots are full.
  // Position is fetched via the get_waitlist_position RPC rather than a raw
  // table read — a regular seller's own read of promotion_waitlist is scoped
  // by RLS to their own row only, so a direct "find everyone waiting" query
  // only ever sees their own single row (hence the position always coming
  // back wrong or blank). The RPC runs with elevated privileges to count
  // correctly without exposing other sellers' rows to the client.
  const fetchBundleWaitlist = useCallback(async () => {
    if (!user) return;
    const { supabase } = require('../../services/supabase');
    const BUNDLE_PLANS = ['grower', 'agri_pro', 'market_leader'];
    try {
      const { data: rows } = await supabase
        .from('promotion_waitlist')
        .select('bundle_name, status, created_at, offer_expires_at')
        .eq('seller_id', user.id)
        .eq('promotion_type', 'carousel')
        .in('status', ['waiting', 'offered'])
        .in('bundle_name', BUNDLE_PLANS);

      const next: Record<string, { onWaitlist: boolean; position: number | null; offerExpiresAt: string | null }> = {};
      for (const plan of BUNDLE_PLANS) {
        const myRow = (rows ?? []).find((r: any) => r.bundle_name === plan);
        if (!myRow) {
          next[plan] = { onWaitlist: false, position: null, offerExpiresAt: null };
          continue;
        }
        if (myRow.status === 'offered') {
          next[plan] = { onWaitlist: true, position: null, offerExpiresAt: myRow.offer_expires_at ?? null };
        } else {
          const { data: pos } = await supabase.rpc('get_waitlist_position', {
            p_seller_id:   user.id,
            p_bundle_name: plan,
          });
          next[plan] = { onWaitlist: true, position: pos ?? null, offerExpiresAt: null };
        }
      }
      setBundleWaitlist(next);
    } catch (e) {
      console.error('bundle waitlist fetch', e);
    }
    // Pinned to user?.id rather than the whole `user` object: if the auth
    // context ever hands out a new `user` object reference on re-render
    // without the id actually changing, this would otherwise get a new
    // identity every render and force the realtime effect below to tear
    // down and rebuild its channels continuously.
  }, [user?.id]);

  useEffect(() => {
    if (!user || bundleCarouselAvailable) return;
    fetchBundleWaitlist();
  }, [user?.id, bundleCarouselAvailable, fetchBundleWaitlist]);

  // Realtime: re-check pool-wide availability the instant a slot changes
  // (held, released, or taken), and re-run this seller's own waitlist state
  // the instant their own promotion_waitlist row changes — no more needing
  // to manually pull-to-refresh to see an offer land.
  useEffect(() => {
    if (!user) return;
    const { supabase } = require('../../services/supabase');

    const slotsChannel = supabase
      .channel('carousel_slots_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'carousel_slots' }, async () => {
        try {
          const [slots, bundleSlots] = await Promise.all([
            isCarouselAvailable(),
            isBundleCarouselAvailable(),
          ]);
          setCarousel(slots);
          setBundleCarousel(bundleSlots);
        } catch (e) {
          console.error('realtime carousel_slots refresh', e);
        }
      })
      .subscribe();

    const waitlistChannel = supabase
      .channel(`promotion_waitlist_changes_${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'promotion_waitlist', filter: `seller_id=eq.${user.id}` },
        () => { fetchBundleWaitlist(); }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(slotsChannel);
      supabase.removeChannel(waitlistChannel);
    };
  }, [user?.id, fetchBundleWaitlist]);

  // ── YOUR PLAN card ───────────────────────────────────────────────────────

  const getPlanState = (): 'free' | 'active' | 'expiring' | 'ended' => {
    if (!subscription) return 'free';
    if (subscription.status === 'ended') return 'ended';
    const days = daysLeft(subscription.ends_at);
    if (days <= 3) return 'expiring';
    return 'active';
  };

  const planState = getPlanState();

  const renderYourPlanCard = () => {
    if (planState === 'free') {
      return (
        <View style={styles.yourPlanCard}>
          <Text style={styles.yourPlanLabel}>YOUR PLAN</Text>
          <Text style={styles.yourPlanName}>Free</Text>
          <Text style={styles.yourPlanSubtitle}>
            Pick a bundle below to get more buyers to see your products
          </Text>
        </View>
      );
    }

    if (!subscription) return null;
    const planName = PLANS[subscription.plan_name]?.name ?? subscription.plan_name;
    const days     = daysLeft(subscription.ends_at);

    if (planState === 'ended') {
      return (
        <View style={[styles.yourPlanCard, styles.yourPlanCardEnded]}>
          <View style={styles.yourPlanRow}>
            <Text style={styles.yourPlanLabel}>YOUR PLAN</Text>
            <View style={styles.endedBadge}>
              <Text style={styles.endedBadgeText}>Ended</Text>
            </View>
          </View>
          <Text style={styles.yourPlanName}>
            Your {planName} plan ended on {formatDateShort(subscription.ends_at)}
          </Text>
          <Text style={styles.yourPlanSubtitle}>
            Update your payment method by{' '}
            {formatDateShort(
              new Date(
                new Date(subscription.ends_at).getTime() + 13 * 24 * 60 * 60 * 1000
              ).toISOString()
            )}{' '}
            to keep your plan.
          </Text>
          <View style={styles.yourPlanAutoRow}>
            <Text style={styles.autoRenewOffText}>Auto-renew OFF</Text>
            <TouchableOpacity onPress={() => navigation.navigate('MyPlan')}>
              <Text style={styles.turnOnText}>Turn On</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={styles.renewGhostBtn}
            onPress={() => setSelectedPlan(subscription.plan_name)}
          >
            <Text style={styles.renewGhostBtnText}>Renew {planName}</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (planState === 'expiring') {
      return (
        <View style={styles.yourPlanCard}>
          <View style={styles.yourPlanRow}>
            <Text style={styles.yourPlanLabel}>YOUR PLAN</Text>
            <Text style={styles.expiringText}>Ends in {days} days</Text>
          </View>
          <Text style={styles.yourPlanName}>{planName}</Text>
          <Text style={styles.yourPlanSubtitle}>
            Renew now so your boosts don't lapse, or turn on auto-renew.
          </Text>
          <View style={styles.yourPlanAutoRow}>
            <Text style={styles.autoRenewOffText}>Auto-renew OFF</Text>
            <TouchableOpacity onPress={() => navigation.navigate('MyPlan')}>
              <Text style={styles.turnOnText}>Turn On</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={styles.renewGhostBtn}
            onPress={() => setSelectedPlan(subscription.plan_name)}
          >
            <Text style={styles.renewGhostBtnText}>Renew {planName}</Text>
          </TouchableOpacity>
        </View>
      );
    }

    // active
    return (
      <View style={styles.yourPlanCard}>
        <View style={styles.yourPlanRow}>
          <Text style={styles.yourPlanLabel}>YOUR PLAN</Text>
          <View style={styles.activeBadge}>
            <Text style={styles.activeBadgeText}>Active</Text>
          </View>
        </View>
        <Text style={styles.yourPlanName}>{planName}</Text>
        <Text style={styles.yourPlanDates}>
          Ends {formatDateShort(subscription.ends_at)} · {days} days left
        </Text>
        <TouchableOpacity
          style={styles.usageRow}
          onPress={() => navigation.navigate('MyPlan')}
        >
          <Text style={styles.usageText}>
            {benefitUsage && benefitUsage.searchAdTotal > 0
              ? `${benefitUsage.searchAdTotal - benefitUsage.searchAdUsed} of ${benefitUsage.searchAdTotal} Search Ads left`
              : 'View your benefits'}
          </Text>
          <ChevronRight size={16} color={GREEN} />
        </TouchableOpacity>
      </View>
    );
  };

  // ── Bundle CTA logic ─────────────────────────────────────────────────────

  const getCtaLabel = (): string => {
    if (!selectedPlan) return 'Choose a plan';
    const plan = PLANS[selectedPlan];
    if (!subscription || subscription.status === 'ended') {
      return `Subscribe to ${plan.name}  ${formatNaira(plan.price)}`;
    }
    if (selectedPlan === subscription.plan_name) {
      return `Renew ${plan.name}  ${formatNaira(plan.price)}`;
    }
    const currentIndex = PLAN_ORDER.indexOf(subscription.plan_name);
    const targetIndex  = PLAN_ORDER.indexOf(selectedPlan);
    if (targetIndex > currentIndex) {
      return `Upgrade to ${plan.name}  ${formatNaira(plan.price)}`;
    }
    return `Switch to ${plan.name}  ${formatNaira(plan.price)}`;
  };

  const handleCtaPress = () => {
    if (!selectedPlan) return;
    // Market Leader never navigates to ReviewAndPay
    if (selectedPlan === 'market_leader') return;
    navigation.navigate('ReviewAndPay', {
      targetPlan:          selectedPlan,
      currentSubscription: subscription,
      walletBalance,
    });
  };

  // ── Bundle card render ───────────────────────────────────────────────────

  // Plans affected by carousel sold-out (Market Leader is NOT — it's always "Get in touch")
  const CAROUSEL_PLANS: PlanKey[] = ['grower', 'agri_pro'];

  const recordMlContact = async (method: string) => {
    if (!user) return;
    setMlContactLoading(true);
    try {
      const { supabase } = require('../../services/supabase');
      const now = new Date().toISOString();
      const { error } = await supabase.from('market_leader_requests').insert({
        seller_id:      user.id,
        contact_method: method,
        contacted_at:   now,
        status:         'pending',
      });
      if (error) throw error;
      setMlContacted(true);
      setMlContactDate(now);
    } catch (e) {
      console.error('record ml contact', e);
    } finally {
      setMlContactLoading(false);
    }
  };

  const handleLeaveBundleWaitlist = async (planKey: PlanKey) => {
    if (!user) return;
    try {
      const { supabase } = require('../../services/supabase');
      await supabase
        .from('promotion_waitlist')
        .delete()
        .eq('seller_id', user.id)
        .eq('promotion_type', 'carousel')
        .eq('bundle_name', planKey)
        .in('status', ['waiting', 'offered']);
      setBundleWaitlist(prev => ({
        ...prev,
        [planKey]: { onWaitlist: false, position: null, offerExpiresAt: null },
      }));
    } catch (e) {
      console.error('leave bundle waitlist', e);
    }
  };

  const formatOfferDeadline = (iso: string) => {
    const d = new Date(iso);
    const dateStr = d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
    const timeStr = d.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit', hour12: true });
    return `${dateStr}, ${timeStr}`;
  };
  const formatTimeLeft = (iso: string) => {
    const ms = new Date(iso).getTime() - Date.now();
    if (ms <= 0) return '0m left';
    const h = Math.floor(ms / (1000 * 60 * 60));
    const m = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
    return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
  };
  const formatContactDate = (iso: string | null) => {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
  };

  const renderBundleCard = (bundle: BundleCard) => {
    const isCurrentPlan   = subscription?.status === 'active' &&
      subscription.plan_name === bundle.key;
    const isSelected      = selectedPlan === bundle.key;
    const isExpanded      = expandedCards[bundle.key] ?? false;
    const isMarketLeader  = bundle.key === 'market_leader';

    // Market Leader is never affected by carousel sold-out — always "Get in touch"
    const hasCarousel = CAROUSEL_PLANS.includes(bundle.key); // excludes market_leader
    const wl          = bundleWaitlist[bundle.key];
    // A personal offer is reserved just for this seller — it must show regardless
    // of whether the pool overall looks "available" (the slot held for them isn't
    // in the open pool). Guard against a stale/expired offer the sweep hasn't
    // cleaned up yet.
    const hasOffer    = !!wl?.offerExpiresAt && new Date(wl.offerExpiresAt).getTime() > Date.now();
    const onWaitlist  = !hasOffer && !!wl?.onWaitlist;
    const slotsFull   = hasCarousel && !bundleCarouselAvailable && !hasOffer;

    // Market Leader card — same selector pattern, contacted state on card
    if (isMarketLeader) {
      return (
        <TouchableOpacity
          key={bundle.key}
          style={[styles.bundleCard, isSelected && styles.bundleCardSelected]}
          onPress={() => setSelectedPlan(bundle.key)}
          activeOpacity={0.85}
        >
          <View style={styles.bundleCardTop}>
            <View style={styles.bundleCardLeft}>
              <View style={styles.bundleNameRow}>
                <Text style={styles.bundleName}>{bundle.name}</Text>
                {isCurrentPlan && (
                  <Text style={styles.currentPlanLabel}>Current Plan</Text>
                )}
              </View>
              <Text style={styles.bundleCustomPrice}>{bundle.priceLabel}</Text>

              {/* Contacted state shown on card */}
              {mlContacted && mlContactDate && (
                <>
                  <Text style={styles.mlCardContactedText}>
                    You contacted us {formatContactDate(mlContactDate)}. Our team will reply.
                  </Text>
                  <TouchableOpacity onPress={() => setContactModal(true)}>
                    <Text style={styles.mlCardContactAgainText}>Contact us again</Text>
                  </TouchableOpacity>
                </>
              )}

              <Text style={styles.bundleTagline}>{bundle.tagline}</Text>
            </View>
            <View style={[styles.radioOuter, isSelected && styles.radioOuterSelected]}>
              {isSelected && <Check size={14} color="#FFFFFF" strokeWidth={3} />}
            </View>
          </View>

          <TouchableOpacity
            style={styles.seeIncludedRow}
            onPress={() => setExpandedCards(prev => ({
              ...prev,
              [bundle.key]: !prev[bundle.key],
            }))}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.seeIncludedText}>See what's included</Text>
            <ChevronDown
              size={16}
              color={GRAY}
              style={{ transform: [{ rotate: isExpanded ? '180deg' : '0deg' }] }}
            />
          </TouchableOpacity>

          {isExpanded && (
            <View style={styles.includedList}>
              {bundle.included.map((item, i) => (
                <View key={i} style={styles.includedRow}>
                  <Check size={14} color={GREEN} strokeWidth={2.5} />
                  <Text style={styles.includedText}>{item}</Text>
                </View>
              ))}
            </View>
          )}
        </TouchableOpacity>
      );
    }

    // Standard bundle card (Starter / Grower / Agri Pro)
    return (
      <TouchableOpacity
        key={bundle.key}
        style={[
          styles.bundleCard,
          isSelected && styles.bundleCardSelected,
        ]}
        onPress={() => setSelectedPlan(bundle.key)}
        activeOpacity={0.85}
      >
        <View style={styles.bundleCardTop}>
          <View style={styles.bundleCardLeft}>
            <View style={styles.bundleNameRow}>
              <Text style={styles.bundleName}>{bundle.name}</Text>
              {isCurrentPlan && (
                <Text style={styles.currentPlanLabel}>Current Plan</Text>
              )}
            </View>
            <Text style={styles.bundlePrice}>{formatNaira(bundle.price)}</Text>

            {/* Sold-out / waitlist / offer indicator — all plain text, never tappable links */}
            {hasOffer && wl?.offerExpiresAt ? (
              <>
                <Text style={styles.bundleSlotOfferText}>
                  Your slot is ready. Claim it by {formatOfferDeadline(wl.offerExpiresAt)}
                </Text>
                <Text style={styles.bundleSlotTimeLeft}>
                  {formatTimeLeft(wl.offerExpiresAt)}
                </Text>
              </>
            ) : onWaitlist ? (
              <>
                <Text style={styles.bundleWaitlistPositionText}>
                  You are #{wl?.position ?? '?'} on the waitlist
                </Text>
                <TouchableOpacity onPress={() => handleLeaveBundleWaitlist(bundle.key)}>
                  <Text style={styles.bundleLeaveWaitlistText}>Leave waitlist</Text>
                </TouchableOpacity>
              </>
            ) : slotsFull ? (
              <Text style={styles.bundleSlotsFullText}>Slots full. Join the waitlist</Text>
            ) : (
              <Text style={styles.bundleTagline}>{bundle.tagline}</Text>
            )}
          </View>
          <View style={[
            styles.radioOuter,
            isSelected && styles.radioOuterSelected,
          ]}>
            {isSelected && (
              <Check size={14} color="#FFFFFF" strokeWidth={3} />
            )}
          </View>
        </View>

        {/* Show tagline below price when in sold-out/waitlist state */}
        {(slotsFull || onWaitlist || hasOffer) && (
          <Text style={[styles.bundleTagline, { marginTop: 6 }]}>{bundle.tagline}</Text>
        )}

        <TouchableOpacity
          style={styles.seeIncludedRow}
          onPress={() => setExpandedCards(prev => ({
            ...prev,
            [bundle.key]: !prev[bundle.key],
          }))}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={styles.seeIncludedText}>See what's included</Text>
          <ChevronDown
            size={16}
            color={GRAY}
            style={{ transform: [{ rotate: isExpanded ? '180deg' : '0deg' }] }}
          />
        </TouchableOpacity>

        {isExpanded && (
          <View style={styles.includedList}>
            {bundle.included.map((item, i) => (
              <View key={i} style={styles.includedRow}>
                <Check size={14} color={GREEN} strokeWidth={2.5} />
                <Text style={styles.includedText}>{item}</Text>
              </View>
            ))}
          </View>
        )}
      </TouchableOpacity>
    );
  };

  // ── Bundles + Boosts content ─────────────────────────────────────────────

  const renderBundlesBoosts = () => (
    <ScrollView
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => fetchAll(true)}
          tintColor={GREEN}
        />
      }
    >
            {bbTab === 'bundles' && renderYourPlanCard()}

      {/* Pill toggle */}
      <View style={styles.pillRow}>
        <TouchableOpacity
          style={[styles.pill, bbTab === 'bundles' && styles.pillActive]}
          onPress={() => setBbTab('bundles')}
        >
          <Sparkles
            size={14}
            color={bbTab === 'bundles' ? GREEN : GRAY}
            strokeWidth={2}
          />
          <Text style={[
            styles.pillText,
            bbTab === 'bundles' && styles.pillTextActive,
          ]}>
            Bundles
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.pill, bbTab === 'boosts' && styles.pillActive]}
          onPress={() => setBbTab('boosts')}
        >
          <Flame
            size={14}
            color={bbTab === 'boosts' ? GREEN : GRAY}
            strokeWidth={2}
          />
          <Text style={[
            styles.pillText,
            bbTab === 'boosts' && styles.pillTextActive,
          ]}>
            Boosts
          </Text>
        </TouchableOpacity>
      </View>

      {bbTab === 'bundles' ? (
        <>
          <Text style={styles.chooseBundleTitle}>Choose your bundle</Text>
          <Text style={styles.chooseBundleSubtitle}>
            Pick a 30-day plan. It renews every 30 days until you turn auto-renew off.
          </Text>
          {BUNDLE_CARDS.map(renderBundleCard)}
        </>
           ) : (
        <BoostsTab
          navigation={navigation}
          userId={user?.id ?? ''}
          subscription={subscription}
          benefitUsage={benefitUsage}
          promotions={promotions}
          carouselAvailable={carouselAvailable}
          bundleCarouselAvailable={bundleCarouselAvailable}
          onJoinWaitlist={() => setWaitlistModal('carousel')}
          refreshKey={boostWaitlistRefreshKey}
        />
      )}

      <View style={{ height: 100 }} />
    </ScrollView>
  );

  // ── My Promotions tab ────────────────────────────────────────────────────

  const totalCreditsRemaining = bundleCredits.reduce(
    (sum: number, c: any) => sum + (c.remaining ?? 0), 0
  );

  const filtered = promotions.filter(p => {
    if (promoTab === 'active')  return p.status === 'active';
    if (promoTab === 'pending') return p.status === 'pending';
    return ['expired', 'rejected', 'cancelled'].includes(p.status);
  });

  const counts = {
    active:  promotions.filter(p => p.status === 'active').length,
    pending: promotions.filter(p => p.status === 'pending').length,
    expired: promotions.filter(p =>
      ['expired', 'rejected', 'cancelled'].includes(p.status)
    ).length,
  };

  const formatDate = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString('en-NG', {
      day: 'numeric', month: 'short', year: 'numeric',
    }) : 'N/A';
      const calcDaysLeft = (iso: string | null): number => {
    if (!iso) return 0;
    return Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
  };

  const renderMyPromotions = () => (
    <View style={{ flex: 1 }}>
      {totalCreditsRemaining > 0 && (
  <TouchableOpacity
    style={styles.creditsBanner}
    onPress={() => navigation.navigate('MyCredits')}
  >
    <Sparkles size={16} color={GREEN} />
    <Text style={styles.creditsBannerText}>
      {(() => {
        const parts: string[] = [];
        const searchLeft   = bundleCredits.filter((c: any) => c.credit_type === 'search_ad').reduce((s: number, c: any) => s + (c.remaining ?? 0), 0);
        const trendingLeft = bundleCredits.filter((c: any) => c.credit_type === 'trending').reduce((s: number, c: any) => s + (c.remaining ?? 0), 0);
        const carouselLeft = bundleCredits.filter((c: any) => c.credit_type === 'carousel').reduce((s: number, c: any) => s + (c.remaining ?? 0), 0);
        if (searchLeft   > 0) parts.push(`${searchLeft} Search Ad${searchLeft   !== 1 ? 's' : ''}`);
        if (trendingLeft > 0) parts.push(`${trendingLeft} Trending`);
        if (carouselLeft > 0) parts.push(`${carouselLeft} Carousel`);
        return `You have ${parts.join(', ')} credit${totalCreditsRemaining !== 1 ? 's' : ''} available`;
      })()}
    </Text>
    <Text style={styles.creditsBannerCta}>Use Now</Text>
  </TouchableOpacity>
)}

      <View style={styles.subTabs}>
        {(['active', 'pending', 'expired'] as PromoTab[]).map(t => (
          <TouchableOpacity
            key={t}
            style={[styles.subTab, promoTab === t && styles.subTabActive]}
            onPress={() => setPromoTab(t)}
          >
            <Text style={[
              styles.subTabText,
              promoTab === t && styles.subTabTextActive,
            ]}>
              {t.charAt(0).toUpperCase() + t.slice(1)}
              {counts[t] > 0 ? ` (${counts[t]})` : ''}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator
          size="large"
          color={GREEN}
          style={{ marginTop: 60 }}
        />
      ) : filtered.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>No {promoTab} promotions</Text>
          <Text style={styles.emptySubtitle}>
            {promoTab === 'active'
              ? 'Boost an ad to get more visibility.'
              : promoTab === 'pending'
              ? 'No submissions awaiting review.'
              : 'Your past promotions will show here.'}
          </Text>
          {promoTab === 'active' && (
            <TouchableOpacity
              style={styles.emptyBtn}
              onPress={() => {
                setMainTab('bundles_boosts');
                setBbTab('boosts');
              }}
            >
              <Text style={styles.emptyBtnText}>Boost an Ad</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          contentContainerStyle={{ padding: 20 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchAll(true)}
              tintColor={GREEN}
            />
          }
                    renderItem={({ item, index }) => {
            const days = calcDaysLeft(item.expires_at);
            const isExpiring = days <= 3 && item.status === 'active';
            const isPaid     = Number(item.amount_paid) > 0;
            const isLast     = index === filtered.length - 1;

            const getTypeLabel = () => {
              const base = TYPE_LABELS[item.promotion_type] ?? item.promotion_type;
              if (!isPaid && item.bundle_name) {
                const plan = item.bundle_name
                  .replace(/_/g, ' ')
                  .replace(/\b\w/g, (c: string) => c.toUpperCase());
                return `${base} (${plan})`;
              }
              return base;
            };

            return (
              <TouchableOpacity
                style={[styles.promoRow, !isLast && styles.promoRowBorder]}
                onPress={() => navigation.navigate('PromotionDetails', { promotionId: item.id })}
                activeOpacity={0.7}
              >
                {item.product_image ? (
                  <Image
                    source={{ uri: item.product_image }}
                    style={styles.promoProductImage}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={[styles.promoProductImage, styles.promoProductImagePlaceholder]} />
                )}
                <View style={styles.promoRowRight}>
                  <Text style={styles.promoProductName} numberOfLines={1}>
                    {item.product_title ?? 'Product'}
                  </Text>
                  <View style={styles.promoBadgeRow}>
                    <View style={styles.promoTypeBadge}>
                      <Text style={styles.promoTypeBadgeText}>{getTypeLabel()}</Text>
                    </View>
                    {isPaid && (
                      <Text style={styles.promoPaidLabel}>
                        ₦{Number(item.amount_paid).toLocaleString()}
                      </Text>
                    )}
                  </View>
                  {item.status === 'active' && item.expires_at && (
                    <Text style={styles.promoDateLine}>
                      Ends {formatDate(item.expires_at)}{' '}
                      <Text style={{ color: isExpiring ? '#D97706' : GREEN }}>
                        · {days} day{days !== 1 ? 's' : ''} left
                      </Text>
                    </Text>
                  )}
                  {['expired', 'rejected', 'cancelled'].includes(item.status) && item.expires_at && (
                    <Text style={styles.promoDateLine}>
                      Ended {formatDate(item.expires_at)}
                    </Text>
                  )}
                  {item.status === 'pending' && (
                    <Text style={[styles.promoDateLine, { color: '#D97706' }]}>
                      Under review
                    </Text>
                  )}
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );

  // ── Bottom CTA bar (bundles tab only) ────────────────────────────────────

  const renderCtaBar = () => {
    if (mainTab !== 'bundles_boosts' || bbTab !== 'bundles') return null;

    // Market Leader: "Get in touch" / "Request sent"
    if (selectedPlan === 'market_leader') {
      const isCurrentPlan = subscription?.status === 'active' &&
        subscription.plan_name === 'market_leader';
      if (isCurrentPlan) {
        return (
          <View style={styles.ctaBar}>
            <View style={[styles.ctaBtn, styles.ctaBtnDisabled]}>
              <Text style={styles.ctaBtnText}>Current plan</Text>
            </View>
          </View>
        );
      }
      if (mlContacted) {
        return (
          <View style={styles.ctaBar}>
            <View style={[styles.ctaBtn, styles.ctaBtnDisabled]}>
              <Text style={styles.ctaBtnText}>Request sent</Text>
            </View>
          </View>
        );
      }
      return (
        <View style={styles.ctaBar}>
          <TouchableOpacity
            style={styles.ctaBtn}
            onPress={() => setContactModal(true)}
            activeOpacity={0.85}
          >
            <Text style={styles.ctaBtnText}>Get in touch</Text>
          </TouchableOpacity>
        </View>
      );
    }

    // Regular carousel plans: sold-out / waitlist / offer / subscribe
    const selHasCarousel = selectedPlan && CAROUSEL_PLANS.includes(selectedPlan);
    const selWl          = selectedPlan ? bundleWaitlist[selectedPlan] : null;
    const selHasOffer    = !!selWl?.offerExpiresAt && new Date(selWl.offerExpiresAt).getTime() > Date.now();
    const selOnWaitlist  = !selHasOffer && !!selWl?.onWaitlist;
    const selSlotsFull   = selHasCarousel && !bundleCarouselAvailable && !selHasOffer;

    if (selHasOffer && selectedPlan) {
      const plan = PLANS[selectedPlan];
      return (
        <View style={styles.ctaBar}>
          <TouchableOpacity
            style={styles.ctaBtn}
            onPress={() => handleCtaPress()}
            activeOpacity={0.85}
          >
            <Text style={styles.ctaBtnText}>
              Subscribe to {plan.name}  {formatNaira(plan.price)}
            </Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (selOnWaitlist) {
      return (
        <View style={styles.ctaBar}>
          <View style={[styles.ctaBtn, styles.ctaBtnDisabled]}>
            <Text style={styles.ctaBtnText}>On the waitlist</Text>
          </View>
        </View>
      );
    }

    if (selSlotsFull) {
      return (
        <View style={styles.ctaBar}>
          <TouchableOpacity
            style={styles.ctaBtn}
            onPress={() => selectedPlan && setWaitlistModal(`bundle_${selectedPlan}`)}
            activeOpacity={0.85}
          >
            <Text style={styles.ctaBtnText}>Join waitlist</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <View style={styles.ctaBar}>
        <TouchableOpacity
          style={[styles.ctaBtn, !selectedPlan && styles.ctaBtnDisabled]}
          onPress={handleCtaPress}
          disabled={!selectedPlan}
          activeOpacity={0.85}
        >
          <Text style={styles.ctaBtnText}>{getCtaLabel()}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <ArrowLeft size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Subscriptions</Text>
        <View style={{ width: 24 }} />
      </View>

      {/* Top level tabs */}
      <View style={styles.mainTabs}>
        <TouchableOpacity
          style={[styles.mainTab, mainTab === 'bundles_boosts' && styles.mainTabActive]}
          onPress={() => setMainTab('bundles_boosts')}
        >
          <Sparkles
            size={14}
            color={mainTab === 'bundles_boosts' ? GREEN : GRAY}
            strokeWidth={2}
          />
          <Text style={[
            styles.mainTabText,
            mainTab === 'bundles_boosts' && styles.mainTabTextActive,
          ]}>
            Bundles
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.mainTab, mainTab === 'my_promotions' && styles.mainTabActive]}
          onPress={() => setMainTab('my_promotions')}
        >
          <Megaphone
            size={14}
            color={mainTab === 'my_promotions' ? GREEN : GRAY}
            strokeWidth={2}
          />
          <Text style={[
            styles.mainTabText,
            mainTab === 'my_promotions' && styles.mainTabTextActive,
          ]}>
            My Promotions
          </Text>
        </TouchableOpacity>
      </View>

      {loading && mainTab !== 'my_promotions' ? (
        <ActivityIndicator
          size="large"
          color={GREEN}
          style={{ marginTop: 60 }}
        />
      ) : mainTab === 'bundles_boosts'
        ? renderBundlesBoosts()
        : renderMyPromotions()}

      {renderCtaBar()}

      {/* Market Leader — Get in touch bottom sheet */}
      <Modal visible={contactModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            {/* Header row */}
            <View style={styles.mlSheetHeader}>
              <Text style={styles.modalTitle}>Get in touch</Text>
              <TouchableOpacity onPress={() => !mlContactLoading && setContactModal(false)}>
                <X size={24} color="#111827" />
              </TouchableOpacity>
            </View>
            <Text style={styles.mlSheetSubtitle}>
              Pick how you would like to reach us. We prefill your message.
            </Text>

            {/* Message box */}
            <View style={styles.mlMessageBox}>
              <View style={styles.mlMessageBoxHeader}>
                <Text style={styles.mlMessageBoxLabel}>Your message</Text>
                <TouchableOpacity
                  style={styles.mlCopyBtn}
                  onPress={() => {
                    const ML_MSG = 'Hello, I want to subscribe to the Market Leader plan. Please contact me with a quote.';
                    Share.share({ message: ML_MSG });
                  }}
                >
                  <Text style={styles.mlCopyText}>Copy</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.mlMessageText}>
                Hello, I want to subscribe to the Market Leader plan. Please contact me with a quote.
              </Text>
            </View>

            {/* Contact rows */}
            {[
              {
                label:    'Whatsapp',
                subtitle: 'Chat with our team',
                bg:       '#25D366',
                icon:     <MessageCircle size={20} color="#FFFFFF" />,
                onPress:  async () => {
                  const msg = encodeURIComponent(
                    'Hello, I want to subscribe to the Market Leader plan. Please contact me with a quote.'
                  );
                  Linking.openURL(`${ADMIN_WA}?text=${msg}`);
                  await recordMlContact('whatsapp');
                },
              },
              {
                label:    'Phone call',
                subtitle: 'Call our team. Say you want Market Leader.',
                bg:       '#BFDBFE',
                icon:     <Phone size={20} color="#1D4ED8" />,
                onPress:  async () => {
                  Linking.openURL(`tel:${ADMIN_PHONE}`);
                  await recordMlContact('phone');
                },
              },
              {
                label:    'Text message',
                subtitle: 'Prefilled text. Carrier charges may apply.',
                bg:       '#E9D5FF',
                icon:     <MessageCircle size={20} color="#7C3AED" />,
                onPress:  async () => {
                  const msg = encodeURIComponent(
                    'Hello, I want to subscribe to the Market Leader plan. Please contact me with a quote.'
                  );
                  Linking.openURL(`sms:${ADMIN_PHONE}?body=${msg}`);
                  await recordMlContact('sms');
                },
              },
              {
                label:    'Email',
                subtitle: 'Prefilled email',
                bg:       '#FED7AA',
                icon:     <Mail size={20} color="#C2410C" />,
                onPress:  async () => {
                  const sub  = encodeURIComponent('Market Leader Package Enquiry');
                  const body = encodeURIComponent(
                    'Hello, I want to subscribe to the Market Leader plan. Please contact me with a quote.'
                  );
                  Linking.openURL(`mailto:support@emilyagros.com?subject=${sub}&body=${body}`);
                  await recordMlContact('email');
                },
              },
            ].map(row => (
              <TouchableOpacity
                key={row.label}
                style={styles.mlContactRow}
                onPress={row.onPress}
                disabled={mlContactLoading}
              >
                <View style={[styles.mlContactIcon, { backgroundColor: row.bg }]}>
                  {row.icon}
                </View>
                <View style={styles.mlContactRowText}>
                  <Text style={styles.mlContactRowLabel}>{row.label}</Text>
                  <Text style={styles.mlContactRowSub}>{row.subtitle}</Text>
                </View>
                <ChevronRight size={18} color={GRAY} />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      {/* Waitlist — Join the waitlist bottom sheet */}
      <Modal visible={!!waitlistModal} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalContent}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {waitlistJoined ? (
                <>
                  {/* Header */}
                  <View style={styles.mlSheetHeader}>
                    <Text style={styles.modalTitle}>You're on the list</Text>
                    <TouchableOpacity onPress={() => { setWaitlistModal(null); setWaitlistJoined(false); }}>
                      <X size={24} color="#111827" />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.modalDesc}>
                    We will reach out via{' '}
                    {waitlistMethod === 'whatsapp' ? 'WhatsApp'
                      : waitlistMethod === 'phone' ? 'Phone call' : 'Email'}{' '}
                    when a slot opens up.
                  </Text>
                  <TouchableOpacity
                    style={[styles.greenBtn, { marginTop: 16 }]}
                    onPress={() => { setWaitlistModal(null); setWaitlistJoined(false); }}
                  >
                    <Text style={styles.greenBtnText}>Done</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  {/* Header row with X */}
                  <View style={styles.mlSheetHeader}>
                    <Text style={styles.modalTitle}>Join the waitlist</Text>
                    <TouchableOpacity
                      onPress={() => {
                        if (waitlistLoading) return;
                        setWaitlistModal(null);
                        setWaitlistInput('');
                        setWaitlistMethod('whatsapp');
                      }}
                    >
                      <X size={24} color="#111827" />
                    </TouchableOpacity>
                  </View>

                  {/* Blue info box — two separate lines */}
                  {(() => {
                    const bundlePlanKey = waitlistModal?.startsWith('bundle_')
                      ? waitlistModal.replace('bundle_', '')
                      : null;
                    const planName = bundlePlanKey
                      ? BUNDLE_CARDS.find(b => b.key === bundlePlanKey)?.name ?? bundlePlanKey
                      : null;
                    return (
                      <View style={styles.wlInfoBox}>
                        <Text style={[styles.wlInfoText, { fontWeight: '700' }]}>
                          {planName ? `${planName} · 30 days` : '30 days'}
                        </Text>
                        <Text style={styles.wlInfoText}>All slots are taken right now.</Text>
                      </View>
                    );
                  })()}

                  {/* Radio options */}
                  {[
                    { key: 'whatsapp' as const, label: 'WhatsApp',   placeholder: 'e.g. 08012345678',      keyboard: 'phone-pad'      as const },
                    { key: 'phone'    as const, label: 'Phone call',  placeholder: 'e.g. 08012345678',      keyboard: 'phone-pad'      as const },
                    { key: 'email'    as const, label: 'Email',       placeholder: 'e.g. you@example.com',  keyboard: 'email-address'  as const },
                  ].map(opt => {
                    const sel = waitlistMethod === opt.key;
                    return (
                      <View key={opt.key}>
                        <TouchableOpacity
                          style={styles.wlRadioRow}
                          onPress={() => { setWaitlistMethod(opt.key); setWaitlistInput(''); }}
                        >
                          <View style={[styles.wlRadioOuter, sel && styles.wlRadioOuterSel]}>
                            {sel && <View style={styles.wlRadioDot} />}
                          </View>
                          <Text style={styles.wlRadioLabel}>{opt.label}</Text>
                        </TouchableOpacity>
                        {sel && (
                          <View style={[styles.phoneInput, { marginBottom: 8, marginLeft: 28 }]}>
                            {opt.key === 'email'
                              ? <Mail size={16} color={GRAY} />
                              : <Phone size={16} color={GRAY} />}
                            <TextInput
                              style={styles.phoneInputText}
                              placeholder={opt.placeholder}
                              placeholderTextColor={GRAY}
                              value={waitlistInput}
                              onChangeText={setWaitlistInput}
                              keyboardType={opt.keyboard}
                              autoCapitalize="none"
                            />
                          </View>
                        )}
                      </View>
                    );
                  })}

                  {/* Disclaimer */}
                  <Text style={styles.wlDisclaimer}>
                    We'll only use this to tell you when a slot opens.
                  </Text>

                  <TouchableOpacity
                    style={[styles.greenBtn, waitlistLoading && { opacity: 0.6 }]}
                    disabled={waitlistLoading}
                    onPress={async () => {
                      if (!user || !waitlistModal) return;
                      if (!waitlistInput.trim()) {
                        const fieldName = waitlistMethod === 'email' ? 'email address' : 'phone number';
                        Alert.alert('Required', `Please enter your ${fieldName}.`);
                        return;
                      }
                      setWaitlistLoading(true);
                      try {
                        const isBundle   = waitlistModal.startsWith('bundle_');
                        const bundleName = isBundle ? waitlistModal.replace('bundle_', '') : undefined;
                        const phone      = waitlistMethod !== 'email' ? waitlistInput.trim() : undefined;
                        const email      = waitlistMethod === 'email' ? waitlistInput.trim() : undefined;

                        const { supabase } = require('../../services/supabase');
                        const { error } = await supabase.from('promotion_waitlist').upsert({
                          seller_id:         user.id,
                          promotion_type:    'carousel',
                          bundle_name:       bundleName ?? 'carousel',
                          status:            'waiting',
                          contact_phone:     phone ?? null,
                          contact_email:     email ?? null,
                          preferred_contact: waitlistMethod,
                        }, {
                          onConflict: 'seller_id,promotion_type,bundle_name',
                          ignoreDuplicates: false,
                        });
                        if (error) throw error;

                        if (isBundle && bundleName) {
                          setBundleWaitlist(prev => ({
                            ...prev,
                            [bundleName]: { onWaitlist: true, position: null, offerExpiresAt: null },
                          }));
                        } else {
                          setBoostWaitlistRefreshKey(k => k + 1);
                        }
                        setWaitlistJoined(true);
                      } catch (e: any) {
                        console.error('join waitlist', e);
                        Alert.alert('Error', e?.message ?? 'Could not join waitlist. Please try again.');
                      } finally {
                        setWaitlistLoading(false);
                      }
                    }}
                  >
                    {waitlistLoading
                      ? <ActivityIndicator color="#FFFFFF" />
                      : <Text style={styles.greenBtnText}>Join waitlist</Text>}
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

// ── Boosts Tab Component ─────────────────────────────────────────────────────

interface BoostsTabProps {
  navigation:              any;
  userId:                  string;
  subscription:            any;
  benefitUsage:            any;
  promotions:              any[];
  carouselAvailable:       boolean;
  bundleCarouselAvailable: boolean;
  onJoinWaitlist:          () => void;
  refreshKey:              number;
}

const BoostsTab = ({
  navigation,
  userId,
  subscription,
  benefitUsage,
  promotions,
  carouselAvailable,
  bundleCarouselAvailable,
  refreshKey,
  onJoinWaitlist,
}: BoostsTabProps) => {
  const [waitlistPosition, setWaitlistPosition]     = useState<number | null>(null);
  const [offerExpiresAt, setOfferExpiresAt]         = useState<string | null>(null);
  const [earliestOpening, setEarliestOpening]       = useState<string | null>(null);
  const [leavingWaitlist, setLeavingWaitlist]       = useState(false);
  // Gates the very first render of the sold-out/waitlist state so it doesn't
  // flash "Sold out / Join waitlist" for a moment before the real state
  // (already on the waitlist, or already offered) comes back from the fetch.
  const [waitlistStateLoading, setWaitlistStateLoading] = useState(true);

  // Boosts tab carousel availability is based on STANDALONE slots only.
  // Bundle slots are reserved for bundle plan credits — irrelevant here.
  const carouselSlotAvailable = carouselAvailable;

  // Position comes from the get_waitlist_position RPC, not a raw table read —
  // a seller's own read of promotion_waitlist is RLS-scoped to their own row
  // only, so a direct "everyone waiting" query always just sees themselves
  // (this was why position was always wrong). The RPC bypasses that safely.
  const fetchStandaloneWaitlistState = useCallback(async () => {
    if (!userId) return;
    const { supabase } = require('../../services/supabase');
    try {
      // Check the seller's own row first (RLS lets them see their own row
      // fine) so we know whether they've actually been offered a slot —
      // the RPC below only counts 'waiting' rows, so an 'offered' row would
      // otherwise just silently disappear from the position count and the
      // UI would fall back to "sold out / join waitlist" as if nothing
      // had happened.
      const { data: myRow } = await supabase
        .from('promotion_waitlist')
        .select('status, offer_expires_at')
        .eq('seller_id', userId)
        .eq('promotion_type', 'carousel')
        .eq('bundle_name', 'carousel')
        .in('status', ['waiting', 'offered'])
        .maybeSingle();

      if (myRow?.status === 'offered' && myRow.offer_expires_at && new Date(myRow.offer_expires_at).getTime() > Date.now()) {
        setOfferExpiresAt(myRow.offer_expires_at);
        setWaitlistPosition(null);
      } else {
        setOfferExpiresAt(null);
        const { data: pos } = await supabase.rpc('get_waitlist_position', {
          p_seller_id:   userId,
          p_bundle_name: 'carousel',
        });
        setWaitlistPosition(pos ?? null);
      }

      // Earliest opening = soonest expires_at on a taken carousel slot
      // (carousel_slots has a public read policy, so this isn't RLS-scoped)
      const { data: soonest } = await supabase
        .from('carousel_slots')
        .select('expires_at')
        .eq('is_available', false)
        .not('expires_at', 'is', null)
        .order('expires_at', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (soonest?.expires_at) {
        const d = new Date(soonest.expires_at);
        setEarliestOpening(
          d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })
        );
      }
    } catch (e) {
      console.error('waitlist fetch', e);
    } finally {
      setWaitlistStateLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId || carouselSlotAvailable) return;
    fetchStandaloneWaitlistState();
  }, [userId, carouselSlotAvailable, fetchStandaloneWaitlistState]);

  // Fires the instant this same client successfully joins the boost
  // waitlist (parent bumps refreshKey right after the insert succeeds),
  // instead of waiting on the realtime round-trip for a row it just wrote.
  useEffect(() => {
    if (!userId || refreshKey === 0) return;
    fetchStandaloneWaitlistState();
  }, [refreshKey]);

  // Realtime: refresh the instant this seller's own waitlist row changes
  // (admin offers them a slot, or it expires) — no manual refresh needed.
  useEffect(() => {
    if (!userId) return;
    const { supabase } = require('../../services/supabase');
    const channel = supabase
      .channel(`standalone_waitlist_changes_${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'promotion_waitlist', filter: `seller_id=eq.${userId}` },
        () => { fetchStandaloneWaitlistState(); }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId, fetchStandaloneWaitlistState]);

  const handleLeaveWaitlist = async () => {
    if (!userId || leavingWaitlist) return;
    setLeavingWaitlist(true);
    try {
      const { supabase } = require('../../services/supabase');
      await supabase
        .from('promotion_waitlist')
        .delete()
        .eq('seller_id', userId)
        .eq('promotion_type', 'carousel')
        .eq('status', 'waiting');
      setWaitlistPosition(null);
      setOfferExpiresAt(null);
    } catch (e) {
      console.error('leave waitlist', e);
    } finally {
      setLeavingWaitlist(false);
    }
  };

  const formatOfferDeadline = (iso: string) => {
    const d = new Date(iso);
    const dateStr = d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
    const timeStr = d.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit', hour12: true });
    return `${dateStr}, ${timeStr}`;
  };
  const formatTimeLeft = (iso: string) => {
    const ms = new Date(iso).getTime() - Date.now();
    if (ms <= 0) return '0m left';
    const h = Math.floor(ms / (1000 * 60 * 60));
    const m = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
    return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
  };

  const activeCount  = promotions.filter(p => p.status === 'active').length;
  const nextExpiring = promotions
    .filter(p => p.status === 'active' && p.expires_at)
    .sort((a, b) => new Date(a.expires_at).getTime() - new Date(b.expires_at).getTime())[0];

  const daysUntil = (iso: string) => {
    const diff = new Date(iso).getTime() - Date.now();
    return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
  };

  const hasCredits = benefitUsage && (
    (benefitUsage.searchAdTotal - benefitUsage.searchAdUsed) > 0 ||
    (benefitUsage.trendingTotal - benefitUsage.trendingUsed) > 0 ||
    (benefitUsage.carouselTotal - benefitUsage.carouselUsed) > 0
  );

  const planLabel = subscription
    ? ({ starter: 'Starter', grower: 'Grower', agri_pro: 'Agri Pro', market_leader: 'Market Leader' }[subscription.plan_name as string] ?? subscription.plan_name)
    : null;

  const BOOST_CARDS = [
    {
      type:        'carousel',
      label:       'Carousel',
      description: 'The most visible spot in the app. Your product rotates on the home screen carousel.',
      price:       '₦2,999',
      credits:     benefitUsage ? benefitUsage.carouselTotal - benefitUsage.carouselUsed : 0,
    },
    {
      type:        'trending',
      label:       'Trending',
      description: "List your product in the 'Trending' section with popular products.",
      price:       '₦1,499',
      credits:     benefitUsage ? benefitUsage.trendingTotal - benefitUsage.trendingUsed : 0,
    },
    {
      type:        'search_ad',
      label:       'Search Ads',
      description: 'Show at the top of the search page before buyers type anything. Highest-intent placement.',
      price:       '₦499',
      credits:     benefitUsage ? benefitUsage.searchAdTotal - benefitUsage.searchAdUsed : 0,
    },
  ];

  const [checkingCarousel, setCheckingCarousel] = useState(false);

  const handleCarouselBoostPress = async () => {
    setCheckingCarousel(true);
    try {
      const { supabase: sb } = require('../../services/supabase');

      // If this seller was notified off the waitlist, a slot may be held
      // specifically for them (slot_type 'held', not 'empty') — that one is
      // theirs to claim even when the general open pool looks empty to
      // everyone else.
      const { data: heldSlots } = await sb
        .from('carousel_slots')
        .select('id')
        .eq('seller_id', userId)
        .eq('slot_purpose', 'standalone')
        .eq('slot_type', 'held')
        .limit(1);

      const hasOwnHeldSlot = !!heldSlots && heldSlots.length > 0;

      if (!hasOwnHeldSlot) {
        const { data: slots } = await sb
          .from('carousel_slots')
          .select('id')
          .eq('is_available', true)
          .eq('slot_purpose', 'standalone')
          .eq('slot_type', 'empty')
          .limit(1);

        if (!slots || slots.length === 0) {
          // Slot was taken between screen load and now — show waitlist
          onJoinWaitlist();
          return;
        }
      }

      navigation.navigate('AdSelection', {
        promotionType: 'carousel',
        bundleName:    undefined,
        useCredit:     false,
        fromBoostTab:  true,
      });
    } catch (e) {
      // On error, still navigate — worst case admin handles overflow
      navigation.navigate('AdSelection', {
        promotionType: 'carousel',
        bundleName:    undefined,
        useCredit:     false,
        fromBoostTab:  true,
      });
    } finally {
      setCheckingCarousel(false);
    }
  };

  const renderCarouselButton = () => {
    if (carouselSlotAvailable) {
      // Normal state — green "Boost a post" with live re-check on press
      return (
        <TouchableOpacity
          style={[boostStyles.boostBtn, checkingCarousel && { opacity: 0.7 }]}
          onPress={handleCarouselBoostPress}
          disabled={checkingCarousel}
        >
          {checkingCarousel
            ? <ActivityIndicator color="#FFFFFF" />
            : <Text style={boostStyles.boostBtnText}>Boost a post</Text>}
        </TouchableOpacity>
      );
    }

    // Don't show sold-out/join-waitlist for a beat before we actually know
    // whether this seller is already waiting or already offered a slot.
    if (waitlistStateLoading) {
      return <ActivityIndicator color={GREEN} style={{ marginVertical: 8 }} />;
    }

    if (offerExpiresAt) {
      return (
        <View>
          <Text style={boostStyles.offerReadyText}>
            Your slot is ready. Claim it by {formatOfferDeadline(offerExpiresAt)}
          </Text>
          <Text style={boostStyles.offerTimeLeftText}>
            {formatTimeLeft(offerExpiresAt)}
          </Text>
          <TouchableOpacity
            style={[boostStyles.boostBtn, checkingCarousel && { opacity: 0.7 }]}
            onPress={handleCarouselBoostPress}
            disabled={checkingCarousel}
          >
            {checkingCarousel
              ? <ActivityIndicator color="#FFFFFF" />
              : <Text style={boostStyles.boostBtnText}>Claim now</Text>}
          </TouchableOpacity>
        </View>
      );
    }

    if (waitlistPosition !== null) {
      // On waitlist state
      return (
        <View>
          <Text style={boostStyles.waitlistPositionText}>
            You are #{waitlistPosition} on the waitlist
          </Text>
          <TouchableOpacity onPress={handleLeaveWaitlist} disabled={leavingWaitlist}>
            <Text style={boostStyles.leaveWaitlistText}>
              {leavingWaitlist ? 'Leaving...' : 'Leave waitlist'}
            </Text>
          </TouchableOpacity>
          <View style={boostStyles.onWaitlistBtn}>
            <Text style={boostStyles.onWaitlistBtnText}>On the waitlist</Text>
          </View>
        </View>
      );
    }

    // Sold out state
    return (
      <View>
        <Text style={boostStyles.soldOutText}>
          Sold out.{earliestOpening ? ` Earliest opening ${earliestOpening}` : ''}
        </Text>
        <TouchableOpacity
          style={boostStyles.joinWaitlistBtn}
          onPress={onJoinWaitlist}
        >
          <Text style={boostStyles.joinWaitlistBtnText}>Join waitlist</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View>
      {/* My promotions card */}
      {activeCount > 0 && (
        <TouchableOpacity
          style={boostStyles.promoCard}
          onPress={() => navigation.navigate('Subscriptions', { initialTab: 'my_promotions' })}
        >
          <View style={boostStyles.promoCardLeft}>
            <Text style={boostStyles.promoCardIcon}>🔥</Text>
            <View>
              <Text style={boostStyles.promoCardTitle}>{activeCount} active promotion{activeCount !== 1 ? 's' : ''}</Text>
              {nextExpiring && (
                <Text style={boostStyles.promoCardSub}>
                  Next one ends in {daysUntil(nextExpiring.expires_at)} days
                </Text>
              )}
            </View>
          </View>
          <ChevronRight size={18} color={GRAY} />
        </TouchableOpacity>
      )}

      {/* Credit strip */}
      {hasCredits && planLabel && (
        <TouchableOpacity
          style={boostStyles.creditStrip}
          onPress={() => navigation.navigate('MyCredits')}
        >
          <View style={boostStyles.creditStripLeft}>
            <Text style={boostStyles.creditStripPlan}>From your {planLabel} plan</Text>
            <Text style={boostStyles.creditStripCounts}>
              {benefitUsage.carouselTotal - benefitUsage.carouselUsed > 0
                ? `${benefitUsage.carouselTotal - benefitUsage.carouselUsed} Carousel · ` : ''}
              {benefitUsage.trendingTotal - benefitUsage.trendingUsed > 0
                ? `${benefitUsage.trendingTotal - benefitUsage.trendingUsed} Trending · ` : ''}
              {benefitUsage.searchAdTotal - benefitUsage.searchAdUsed > 0
                ? `${benefitUsage.searchAdTotal - benefitUsage.searchAdUsed} Search Ads` : ''}
              {' left'}
            </Text>
          </View>
          <ChevronRight size={18} color={GRAY} />
        </TouchableOpacity>
      )}

      {/* Boost cards */}
      <Text style={boostStyles.boostTitle}>Boost your products</Text>
      <Text style={boostStyles.boostSubtitle}>
        Boosts put individual products in front of more buyers. Pay once, no renewals.
      </Text>

      {BOOST_CARDS.map(card => (
        <View key={card.type} style={styles.bundleCard}>
          <View style={styles.bundleCardTop}>
            <View style={styles.bundleCardLeft}>
              <View style={styles.bundleNameRow}>
                <Text style={styles.bundleName}>{card.label}</Text>
                {card.credits > 0 && (
                  <View style={boostStyles.includedBadge}>
                    <Text style={boostStyles.includedBadgeText}>
                      {card.credits} included in plan
                    </Text>
                  </View>
                )}
              </View>
              <Text style={styles.bundlePrice}>
                from {card.price}
                <Text style={{ fontSize: 14, fontWeight: '400', color: GRAY }}>/week</Text>
              </Text>
              <Text style={styles.bundleTagline}>{card.description}</Text>
            </View>
          </View>

          {card.type === 'carousel' ? (
            renderCarouselButton()
          ) : (
            <TouchableOpacity
              style={boostStyles.boostBtn}
              onPress={() => navigation.navigate('AdSelection', {
                promotionType: card.type,
                bundleName:    undefined,
                useCredit:     false,
                fromBoostTab:  true,
              })}
            >
              <Text style={boostStyles.boostBtnText}>Boost a post</Text>
            </TouchableOpacity>
          )}
        </View>
      ))}

      <View style={{ height: 100 }} />
    </View>
  );
};

const boostStyles = StyleSheet.create({
  scroll:              { padding: 20, paddingBottom: 40 },
  promoCard:           { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 12, marginBottom: 8 },
  promoCardLeft:       { flexDirection: 'row', alignItems: 'center', gap: 10 },
  promoCardIcon:       { fontSize: 18 },
  promoCardTitle:      { fontSize: 14, fontWeight: '700', color: '#111827' },
  promoCardSub:        { fontSize: 12, color: GRAY, marginTop: 1 },
  creditStrip:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F9FAFB', borderRadius: 12, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: '#E5E7EB' },
  creditStripLeft:     { flex: 1 },
  creditStripPlan:     { fontSize: 11, color: GRAY, marginBottom: 2 },
  creditStripCounts:   { fontSize: 13, fontWeight: '600', color: '#111827' },
  boostTitle:          { fontSize: 22, fontWeight: '700', color: '#111827', marginBottom: 6 },
  boostSubtitle:       { fontSize: 14, color: GRAY, lineHeight: 20, marginBottom: 20 },
  // boostCard:           { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 14, marginBottom: 10 },
  boostCard:           { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 16, marginBottom: 12, backgroundColor: '#FFFFFF' },
  boostCardTop:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 },
  boostCardLabel:      { fontSize: 16, fontWeight: '700', color: '#111827' },
  includedBadge:       { backgroundColor: '#F0FDF4', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10 },
  includedBadgeText:   { fontSize: 11, fontWeight: '700', color: GREEN },
  boostCardDesc:       { fontSize: 13, color: GRAY, lineHeight: 18, marginBottom: 10 },
  boostCardPrice:      { fontSize: 22, fontWeight: '700', color: '#111827', marginBottom: 6 },
  boostCardPriceNum:   { fontSize: 18, fontWeight: '700', color: '#111827' },
  boostBtn:            { height: 48, backgroundColor: GREEN, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  boostBtnText:        { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  // Carousel sold-out / waitlist states
  soldOutText:         { fontSize: 13, fontWeight: '600', color: '#D97706', marginBottom: 10 },
  joinWaitlistBtn:     { height: 48, backgroundColor: '#111827', borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  joinWaitlistBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  waitlistPositionText:{ fontSize: 13, fontWeight: '600', color: '#D97706', marginBottom: 4 },
  leaveWaitlistText:   { fontSize: 13, fontWeight: '700', color: GREEN, marginBottom: 10 },
  offerReadyText:      { fontSize: 13, fontWeight: '600', color: '#D97706', marginBottom: 2 },
  offerTimeLeftText:   { fontSize: 13, color: '#374151', marginBottom: 10 },
  onWaitlistBtn:       { height: 48, backgroundColor: '#F3F4F6', borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  onWaitlistBtnText:   { color: GRAY, fontSize: 15, fontWeight: '700' },
});

const styles = StyleSheet.create({
  safe:                  { flex: 1, backgroundColor: '#FFFFFF' },
  header:                { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  headerTitle:           { fontSize: 18, fontWeight: '700', color: '#111827' },

  // Top level tabs
  mainTabs:              { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  mainTab:               { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 13, gap: 6 },
  mainTabActive:         { borderBottomWidth: 3, borderBottomColor: GREEN },
  mainTabText:           { fontSize: 13, color: GRAY, fontWeight: '500' },
  mainTabTextActive:     { color: GREEN, fontWeight: '700' },

  scroll:                { padding: 20, paddingBottom: 40 },

  // YOUR PLAN card
  yourPlanCard:          { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 16, marginBottom: 20 },
  yourPlanCardEnded:     { borderColor: '#EF4444' },
  yourPlanRow:           { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  yourPlanLabel:         { fontSize: 12, fontWeight: '600', color: GRAY, letterSpacing: 0.5 },
  yourPlanName:          { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 4 },
  yourPlanSubtitle:      { fontSize: 13, color: GRAY, lineHeight: 18 },
  yourPlanDates:         { fontSize: 13, color: GRAY, marginBottom: 8 },
  yourPlanAutoRow:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, marginBottom: 10 },
  autoRenewOffText:      { fontSize: 13, color: GRAY },
  turnOnText:            { fontSize: 13, fontWeight: '700', color: GREEN },
  activeBadge:           { backgroundColor: '#DCFCE7', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6 },
  activeBadgeText:       { fontSize: 12, fontWeight: '700', color: '#166534' },
  endedBadge:            { backgroundColor: '#FEE2E2', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6 },
  endedBadgeText:        { fontSize: 12, fontWeight: '700', color: '#DC2626' },
  expiringText:          { fontSize: 13, fontWeight: '700', color: '#D97706' },
  usageRow:              { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  usageText:             { fontSize: 13, fontWeight: '600', color: GREEN },
  renewGhostBtn:         { height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: GREEN, justifyContent: 'center', alignItems: 'center', marginTop: 4 },
  renewGhostBtnText:     { fontSize: 14, fontWeight: '700', color: GREEN },

  // Pill toggle
  pillRow:               { flexDirection: 'row', backgroundColor: '#F3F4F6', borderRadius: 24, padding: 4, marginBottom: 24 },
  pill:                  { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 20 },
  pillActive:            { backgroundColor: '#FFFFFF' },
  pillText:              { fontSize: 14, fontWeight: '600', color: GRAY },
  pillTextActive:        { color: '#111827', fontWeight: '700' },

  // Bundle cards
  chooseBundleTitle:     { fontSize: 22, fontWeight: '700', color: '#111827', marginBottom: 6 },
  chooseBundleSubtitle:  { fontSize: 14, color: GRAY, lineHeight: 20, marginBottom: 20 },
  bundleCard:            { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 16, marginBottom: 12, backgroundColor: '#FFFFFF' },
  bundleCardSelected:    { borderColor: GREEN, borderWidth: 2 },
  bundleCardTop:         { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  bundleCardLeft:        { flex: 1, marginRight: 12 },
  bundleNameRow:         { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  bundleName:            { fontSize: 16, fontWeight: '700', color: '#111827' },
  currentPlanLabel:      { fontSize: 12, color: GRAY, fontWeight: '500' },
  bundlePrice:           { fontSize: 22, fontWeight: '700', color: '#111827', marginBottom: 6 },
  bundleTagline:         { fontSize: 13, color: GRAY, lineHeight: 18, marginBottom: 12 },
  mlCardContactedText:   { fontSize: 13, color: '#D97706', lineHeight: 18, marginTop: 4 },
  mlCardContactAgainText:{ fontSize: 13, color: GREEN, fontWeight: '600', marginTop: 4, marginBottom: 4 },
  bundleSlotsFullText:   { fontSize: 13, fontWeight: '700', color: '#D97706', marginBottom: 4 },
  bundleWaitlistPositionText: { fontSize: 13, fontWeight: '600', color: '#D97706', marginBottom: 2 },
  bundleLeaveWaitlistText: { fontSize: 13, fontWeight: '700', color: GREEN, marginBottom: 4 },
  bundleSlotOfferText:   { fontSize: 13, fontWeight: '600', color: '#D97706', marginBottom: 2 },
  bundleSlotTimeLeft:    { fontSize: 13, color: '#374151', marginBottom: 4 },
  radioOuter:            { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: '#9CA3AF', justifyContent: 'center', alignItems: 'center', marginTop: 2 },
  radioOuterSelected:    { backgroundColor: GREEN, borderColor: GREEN },
  seeIncludedRow:        { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  seeIncludedText:       { fontSize: 13, fontWeight: '600', color: '#111827' },
  includedList:          { marginTop: 12, gap: 8 },
  includedRow:           { flexDirection: 'row', alignItems: 'center', gap: 8 },
  includedText:          { fontSize: 13, color: '#374151', flex: 1 },

  // Boosts placeholder
  boostsPlaceholder:     { alignItems: 'center', justifyContent: 'center', paddingTop: 60 },
  boostsPlaceholderText: { fontSize: 15, color: GRAY },

  // CTA bar
  ctaBar:                { backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#F3F4F6', padding: 16, paddingBottom: 24 },
  ctaBtn:                { height: 56, backgroundColor: GREEN, borderRadius: 28, justifyContent: 'center', alignItems: 'center' },
  ctaBtnDisabled:        { backgroundColor: '#9CA3AF' },
  ctaBtnText:            { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },

  // My Promotions
  creditsBanner:         { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F0FDF4', margin: 16, marginBottom: 0, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#D1FAE5' },
  creditsBannerText:     { flex: 1, fontSize: 13, color: '#111827', fontWeight: '500' },
  creditsBannerCta:      { fontSize: 13, fontWeight: '700', color: GREEN },
  subTabs:               { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  subTab:                { flex: 1, paddingVertical: 12, alignItems: 'center' },
  subTabActive:          { borderBottomWidth: 3, borderBottomColor: GREEN },
  subTabText:            { fontSize: 14, color: GRAY, fontWeight: '500' },
  subTabTextActive:      { color: GREEN, fontWeight: '700' },
  emptyContainer:        { alignItems: 'center', marginTop: 80, paddingHorizontal: 40 },
  emptyTitle:            { fontSize: 18, fontWeight: '700', color: '#111827', marginBottom: 8 },
  emptySubtitle:         { fontSize: 14, color: GRAY, textAlign: 'center', marginBottom: 24 },
  emptyBtn:              { backgroundColor: GREEN, paddingHorizontal: 32, paddingVertical: 12, borderRadius: 24 },
  emptyBtnText:          { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  promoCard:             { borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB', padding: 16, marginBottom: 12 },
  promoTopRow:           { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  promoName:             { fontSize: 16, fontWeight: '700', color: '#111827', flex: 1, marginRight: 8 },
  statusBadge:           { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6 },
  statusText:            { fontSize: 12, fontWeight: '700' },
  promoPriceText:        { fontSize: 18, fontWeight: '700', color: '#111827', marginBottom: 8 },
  promoPeriod:           { fontSize: 14, fontWeight: '400', color: GRAY },
  promoDatesRow:         { flexDirection: 'row', justifyContent: 'space-between' },
  promoDateText:         { fontSize: 13, color: GRAY },
  promoViews:            { fontSize: 13, color: GRAY },
  renewBtn:              { marginTop: 12, height: 40, borderWidth: 1.5, borderColor: GREEN, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  renewBtnText:          { color: GREEN, fontWeight: '700', fontSize: 14 },

  promoRow:                    { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 4 },
  promoRowBorder:              { borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  promoProductImage:           { width: 64, height: 64, borderRadius: 8, marginRight: 12, flexShrink: 0 },
  promoProductImagePlaceholder:{ backgroundColor: '#F3F4F6' },
  promoRowRight:               { flex: 1 },
  promoProductName:            { fontSize: 14, fontWeight: '600', color: '#111827', marginBottom: 5 },
  promoBadgeRow:               { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 5 },
  promoTypeBadge:              { backgroundColor: '#F3F4F6', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6 },
  promoTypeBadgeText:          { fontSize: 12, fontWeight: '600', color: '#374151' },
  promoPaidLabel:              { fontSize: 12, color: GRAY },
  promoDateLine:               { fontSize: 13, color: GRAY },

  // Bundle cards — Market Leader extras
  bundleCustomPrice:     { fontSize: 15, fontWeight: '600', color: '#374151', marginBottom: 6 },
  getInTouchBtn:         { height: 44, borderRadius: 22, backgroundColor: GREEN, justifyContent: 'center', alignItems: 'center', marginBottom: 12, marginTop: 4 },
  getInTouchBtnText:     { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },

  // Modals
  modalOverlay:          { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  modalContent:          { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, paddingBottom: 44 },
  modalHandle:           { width: 40, height: 4, backgroundColor: '#E5E7EB', borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  modalClose:            { alignSelf: 'flex-end', marginBottom: 8 },
  modalTitle:            { fontSize: 22, fontWeight: '700', color: '#111827', marginBottom: 16 },
  modalDesc:             { fontSize: 14, color: GRAY, lineHeight: 22, marginBottom: 24 },
  greenBtn:              { height: 52, backgroundColor: GREEN, borderRadius: 26, justifyContent: 'center', alignItems: 'center', marginBottom: 12, marginTop: 8 },
  greenBtnText:          { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  inputLabel:            { fontSize: 13, fontWeight: '600', color: '#111827', marginBottom: 6 },
  phoneInput:            { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderColor: '#E5E7EB', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 16 },
  phoneInputText:        { flex: 1, fontSize: 15, color: '#111827' },

  // Market Leader "Get in touch" sheet
  mlSheetHeader:         { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  mlSheetSubtitle:       { fontSize: 14, color: GRAY, marginBottom: 16, lineHeight: 20 },
  mlMessageBox:          { backgroundColor: '#F9FAFB', borderRadius: 12, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: '#E5E7EB' },
  mlMessageBoxHeader:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  mlMessageBoxLabel:     { fontSize: 14, fontWeight: '700', color: '#111827' },
  mlMessageText:         { fontSize: 14, color: '#374151', lineHeight: 20 },
  mlCopyBtn:             { alignSelf: 'flex-start' },
  mlCopyText:            { fontSize: 13, fontWeight: '600', color: '#2563EB' },
  mlContactedBanner:     { backgroundColor: '#FFF7ED', borderRadius: 10, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: '#FED7AA' },
  mlContactedText:       { fontSize: 13, color: '#D97706', marginBottom: 4 },
  mlContactAgainText:    { fontSize: 13, fontWeight: '700', color: GREEN },
  mlContactIcon:         { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  mlContactRow:          { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 14, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  mlContactRowText:      { flex: 1 },
  mlContactRowLabel:     { fontSize: 15, fontWeight: '600', color: '#111827', marginBottom: 2 },
  mlContactRowSub:       { fontSize: 12, color: GRAY },

  // Waitlist sheet
  wlInfoBox:             { backgroundColor: '#EFF6FF', borderRadius: 10, padding: 12, marginBottom: 20, borderWidth: 1, borderColor: '#BFDBFE' },
  wlInfoText:            { fontSize: 13, color: '#1D4ED8', fontWeight: '500' },
  wlRadioRow:            { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  wlRadioOuter:          { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: '#9CA3AF', justifyContent: 'center', alignItems: 'center' },
  wlRadioOuterSel:       { borderColor: GREEN },
  wlRadioDot:            { width: 10, height: 10, borderRadius: 5, backgroundColor: GREEN },
  wlRadioLabel:          { fontSize: 15, color: '#111827', fontWeight: '500' },
  wlDisclaimer:          { fontSize: 12, color: GRAY, lineHeight: 18, marginTop: 12, marginBottom: 4 },
});