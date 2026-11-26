// src/services/subscriptionService.ts

import { supabase } from './supabase';

export const PLANS = {
  starter:       { name: 'Starter',       price: 5999,  key: 'starter' },
  grower:        { name: 'Grower',        price: 17999, key: 'grower' },
  agri_pro:      { name: 'Agri Pro',      price: 29999, key: 'agri_pro' },
  market_leader: { name: 'Market Leader', price: 59999, key: 'market_leader' },
} as const;

export type PlanKey = keyof typeof PLANS;

export const PLAN_ORDER: PlanKey[] = ['starter', 'grower', 'agri_pro', 'market_leader'];

export function isPlanHigher(a: PlanKey, b: PlanKey): boolean {
  return PLAN_ORDER.indexOf(a) > PLAN_ORDER.indexOf(b);
}

export function isPlanLower(a: PlanKey, b: PlanKey): boolean {
  return PLAN_ORDER.indexOf(a) < PLAN_ORDER.indexOf(b);
}

const BUNDLE_CREDITS_CONFIG: Record<PlanKey, {
  search_ads: number;
  trending:   number;
  carousel:   number;
}> = {
  starter:       { search_ads: 5,  trending: 1, carousel: 0 },
  grower:        { search_ads: 5,  trending: 1, carousel: 1 },
  agri_pro:      { search_ads: 15, trending: 1, carousel: 1 },
  market_leader: { search_ads: 30, trending: 1, carousel: 3 },
};

export interface Subscription {
  id:                  string;
  user_id:             string;
  plan_name:           PlanKey;
  status:              'active' | 'ended' | 'scheduled';
  starts_at:           string;
  ends_at:             string;
  auto_renew:          boolean;
  renew_from:          'wallet' | 'card';
  scheduled_plan_name: PlanKey | null;
  renew_failed_at:     string | null;
  renew_retry_count:   number;
  created_at:          string;
  updated_at:          string;
}

export interface SubscriptionPayment {
  id:              string;
  user_id:         string;
  subscription_id: string | null;
  plan_name:       string;
  payment_type:    'new_plan' | 'renewal' | 'automatic_renewal' | 'upgrade' | 'switch_lower_plan';
  gross_amount:    number;
  credit_applied:  number;
  amount_paid:     number;
  payment_method:  'wallet' | 'card' | 'bank_transfer';
  card_last4:      string | null;
  card_brand:      string | null;
  flw_reference:   string | null;
  flw_tx_id:       string | null;
  flw_status:      'successful' | 'failed' | 'pending' | 'cancelled';
  valid_from:      string;
  valid_to:        string;
  created_at:      string;
}

export interface SavedCard {
  id:              string;
  user_id:         string;
  flw_token:       string;
  flw_customer_id: string | null;
  card_last4:      string;
  card_brand:      string;
  card_expiry:     string;
  expires_at:      string | null;
  is_default:      boolean;
  created_at:      string;
}

export interface ReviewAndPayParams {
  userId:              string;
  targetPlan:          PlanKey;
  currentSubscription: Subscription | null;
  walletBalance:       number;
  savedCard:           SavedCard | null;
}

export interface ReviewAndPayData {
  paymentType:       'new_plan' | 'renewal' | 'automatic_renewal' | 'upgrade' | 'switch_lower_plan';
  planName:          PlanKey;
  planPrice:         number;
  creditApplied:     number;
  totalToday:        number;
  nextChargeDate:    string | null;
  nextChargeAmount:  number;
  startsAt:          string;
  endsAt:            string;
  currentPlanEndsAt: string | null;
}

export interface BenefitUsage {
  trendingTotal:   number;
  trendingUsed:    number;
  trendingRunning: number;
  searchAdTotal:   number;
  searchAdUsed:    number;
  carouselTotal:   number;
  carouselUsed:    number;
}

export function generateReference(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let ref = 'EA-';
  for (let i = 0; i < 6; i++) {
    ref += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return ref;
}

export async function getSubscription(userId: string): Promise<Subscription | null> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data as Subscription | null;
}

export async function getWalletBalance(userId: string): Promise<number> {
  const { data, error } = await supabase
    .from('profiles')
    .select('wallet_balance')
    .eq('id', userId)
    .single();
  if (error) throw error;
  return data?.wallet_balance ?? 0;
}

export async function getSavedCard(userId: string): Promise<SavedCard | null> {
  const { data, error } = await supabase
    .from('saved_cards')
    .select('*')
    .eq('user_id', userId)
    .eq('is_default', true)
    .maybeSingle();
  if (error) throw error;
  return data as SavedCard | null;
}

export async function removeSavedCard(cardId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('saved_cards')
    .delete()
    .eq('id', cardId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function saveCard(params: {
  userId:        string;
  flwToken:      string;
  flwCustomerId: string;
  cardLast4:     string;
  cardBrand:     string;
  cardExpiry:    string;
  expiresAt:     string;
}): Promise<SavedCard> {
  await supabase
    .from('saved_cards')
    .update({ is_default: false })
    .eq('user_id', params.userId);

  const { data, error } = await supabase
    .from('saved_cards')
    .upsert({
      user_id:         params.userId,
      flw_token:       params.flwToken,
      flw_customer_id: params.flwCustomerId,
      card_last4:      params.cardLast4,
      card_brand:      params.cardBrand,
      card_expiry:     params.cardExpiry,
      expires_at:      params.expiresAt,
      is_default:      true,
    }, { onConflict: 'user_id,flw_token' })
    .select()
    .single();
  if (error) throw error;
  return data as SavedCard;
}

export async function getPaymentHistory(userId: string): Promise<SubscriptionPayment[]> {
  const { data, error } = await supabase
    .from('subscription_payments')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as SubscriptionPayment[];
}

export async function getBenefitUsage(userId: string): Promise<BenefitUsage> {
  const now = new Date().toISOString();

  const { data: credits } = await supabase
    .from('bundle_credits')
    .select('credit_type, total_credits, used_credits')
    .eq('seller_id', userId)
    .gt('expires_at', now);

  const rows = credits ?? [];

  const searchAdTotal  = rows.filter((c: any) => c.credit_type === 'search_ad').reduce((s: number, c: any) => s + c.total_credits, 0);
  const searchAdUsed   = rows.filter((c: any) => c.credit_type === 'search_ad').reduce((s: number, c: any) => s + c.used_credits, 0);
  const trendingTotal  = rows.filter((c: any) => c.credit_type === 'trending').reduce((s: number, c: any) => s + c.total_credits, 0);
  const trendingUsed   = rows.filter((c: any) => c.credit_type === 'trending').reduce((s: number, c: any) => s + c.used_credits, 0);
  const carouselTotal  = rows.filter((c: any) => c.credit_type === 'carousel').reduce((s: number, c: any) => s + c.total_credits, 0);
  const carouselUsed   = rows.filter((c: any) => c.credit_type === 'carousel').reduce((s: number, c: any) => s + c.used_credits, 0);

  return {
    trendingTotal, trendingUsed, trendingRunning: trendingUsed,
    searchAdTotal, searchAdUsed,
    carouselTotal, carouselUsed,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// COMPUTE: always compute fresh from DB — never trust stale route params
// ─────────────────────────────────────────────────────────────────────────────

export function computeReviewAndPay(params: ReviewAndPayParams): ReviewAndPayData {
  const { targetPlan, currentSubscription } = params;
  const planPrice = PLANS[targetPlan].price;
  const now       = new Date();

  // No active subscription — first time or expired
  if (!currentSubscription || currentSubscription.status === 'ended') {
    const startsAt = new Date(now);
    const endsAt   = new Date(now);
    endsAt.setDate(endsAt.getDate() + 30);
    return {
      paymentType:       'new_plan',
      planName:          targetPlan,
      planPrice,
      creditApplied:     0,
      totalToday:        planPrice,
      nextChargeDate:    endsAt.toISOString(),
      nextChargeAmount:  planPrice,
      startsAt:          startsAt.toISOString(),
      endsAt:            endsAt.toISOString(),
      currentPlanEndsAt: null,
    };
  }

  const currentEndsAt    = new Date(currentSubscription.ends_at);
  const currentPlanPrice = PLANS[currentSubscription.plan_name].price;

  // Upgrade to higher plan
  if (isPlanHigher(targetPlan, currentSubscription.plan_name)) {
    const unusedDays    = Math.max(0, Math.floor((currentEndsAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
    const creditApplied = Math.round((unusedDays / 30) * currentPlanPrice);
    const totalToday    = Math.max(0, planPrice - creditApplied);
    const startsAt      = new Date(now);
    const endsAt        = new Date(now);
    endsAt.setDate(endsAt.getDate() + 30);
    return {
      paymentType:       'upgrade',
      planName:          targetPlan,
      planPrice,
      creditApplied,
      totalToday,
      nextChargeDate:    endsAt.toISOString(),
      nextChargeAmount:  planPrice,
      startsAt:          startsAt.toISOString(),
      endsAt:            endsAt.toISOString(),
      currentPlanEndsAt: currentSubscription.ends_at,
    };
  }

  // Switch to lower plan — scheduled for end of current period
  if (isPlanLower(targetPlan, currentSubscription.plan_name)) {
    const newPlanEndsAt = new Date(currentEndsAt);
    newPlanEndsAt.setDate(newPlanEndsAt.getDate() + 30);
    return {
      paymentType:       'switch_lower_plan',
      planName:          targetPlan,
      planPrice,
      creditApplied:     0,
      totalToday:        0,
      nextChargeDate:    currentEndsAt.toISOString(),
      nextChargeAmount:  planPrice,
      startsAt:          currentEndsAt.toISOString(),
      endsAt:            newPlanEndsAt.toISOString(),
      currentPlanEndsAt: currentSubscription.ends_at,
    };
  }

  // Same plan — renewal
  const renewalStartsAt = currentSubscription.status === 'active' ? new Date(currentEndsAt) : new Date(now);
  const renewalEndsAt   = new Date(renewalStartsAt);
  renewalEndsAt.setDate(renewalEndsAt.getDate() + 30);
  return {
    paymentType:       'renewal',
    planName:          targetPlan,
    planPrice,
    creditApplied:     0,
    totalToday:        planPrice,
    nextChargeDate:    renewalEndsAt.toISOString(),
    nextChargeAmount:  planPrice,
    startsAt:          renewalStartsAt.toISOString(),
    endsAt:            renewalEndsAt.toISOString(),
    currentPlanEndsAt: currentSubscription.ends_at,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// WRITE: ACTIVATE BUNDLE BENEFITS
// ─────────────────────────────────────────────────────────────────────────────

async function activateBundleBenefits(params: {
  userId:   string;
  planKey:  PlanKey;
  startsAt: string;
  endsAt:   string;
}): Promise<void> {
  const { userId, planKey, endsAt, startsAt } = params;
  const now = new Date(startsAt);

  // Expire existing active credits
  await supabase
    .from('bundle_credits')
    .update({ expires_at: now.toISOString() })
    .eq('seller_id', userId)
    .gt('expires_at', now.toISOString());

  const config   = BUNDLE_CREDITS_CONFIG[planKey];
  const inserts: any[] = [];

  if (config.search_ads > 0) inserts.push({
    seller_id: userId, bundle_name: planKey, promotion_id: null,
    credit_type: 'search_ad', total_credits: config.search_ads, used_credits: 0, expires_at: endsAt,
  });

  if (config.trending > 0) inserts.push({
    seller_id: userId, bundle_name: planKey, promotion_id: null,
    credit_type: 'trending', total_credits: config.trending, used_credits: 0, expires_at: endsAt,
  });

  if (config.carousel > 0) inserts.push({
    seller_id: userId, bundle_name: planKey, promotion_id: null,
    credit_type: 'carousel', total_credits: config.carousel, used_credits: 0, expires_at: endsAt,
  });

  if (inserts.length > 0) {
    const { error } = await supabase.from('bundle_credits').insert(inserts);
    if (error) throw error;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// WRITE: PAY WITH WALLET
// Fetches fresh subscription from DB before computing — never trusts stale params
// ─────────────────────────────────────────────────────────────────────────────

export async function paySubscriptionWithWallet(params: {
  userId:     string;
  targetPlan: PlanKey;
  autoRenew:  boolean;
}): Promise<{ subscription: Subscription; payment: SubscriptionPayment }> {
  const { userId, targetPlan, autoRenew } = params;

  // 1. Fetch fresh data from DB
  const [currentSub, balance] = await Promise.all([
    getSubscription(userId),
    getWalletBalance(userId),
  ]);

  // 2. Compute review data fresh
  const reviewData = computeReviewAndPay({
    userId,
    targetPlan,
    currentSubscription: currentSub,
    walletBalance:       balance,
    savedCard:           null,
  });

  // 3. Check wallet
  if (balance < reviewData.totalToday) throw new Error('INSUFFICIENT_BALANCE');

  const reference = generateReference();
  const isSwitch  = reviewData.paymentType === 'switch_lower_plan';

  // 4. Deduct wallet
  if (reviewData.totalToday > 0) {
    const { error } = await supabase
      .from('profiles')
      .update({ wallet_balance: balance - reviewData.totalToday })
      .eq('id', userId);
    if (error) throw error;
  }

  // 5. Upsert subscription
  const subscriptionPayload: any = isSwitch
    ? {
        user_id:             userId,
        plan_name:           currentSub?.plan_name ?? targetPlan,
        status:              'active',
        starts_at:           reviewData.startsAt,
        ends_at:             reviewData.currentPlanEndsAt ?? reviewData.endsAt,
        auto_renew:          autoRenew,
        renew_from:          'wallet',
        scheduled_plan_name: targetPlan,
      }
    : {
        user_id:             userId,
        plan_name:           targetPlan,
        status:              'active',
        starts_at:           reviewData.startsAt,
        ends_at:             reviewData.endsAt,
        auto_renew:          autoRenew,
        renew_from:          'wallet',
        scheduled_plan_name: null,
      };

  const { data: subData, error: subError } = await supabase
    .from('subscriptions')
    .upsert(subscriptionPayload, { onConflict: 'user_id' })
    .select()
    .single();
  if (subError) throw subError;
  const subscription = subData as Subscription;

  // 6. Sync profiles
  await supabase
    .from('profiles')
    .update({
      active_plan_id:          isSwitch ? (currentSub?.plan_name ?? targetPlan) : targetPlan,
      subscription_expires_at: isSwitch ? reviewData.currentPlanEndsAt : reviewData.endsAt,
      auto_renewal:            autoRenew,
    })
    .eq('id', userId);

  // 7. Record payment
  const { data: payData, error: payError } = await supabase
    .from('subscription_payments')
    .insert({
      user_id:         userId,
      subscription_id: subscription.id,
      plan_name:       targetPlan,
      payment_type:    reviewData.paymentType,
      gross_amount:    reviewData.planPrice,
      credit_applied:  reviewData.creditApplied,
      amount_paid:     reviewData.totalToday,
      payment_method:  'wallet',
      flw_reference:   reference,
      flw_status:      'successful',
      valid_from:      reviewData.startsAt,
      valid_to:        reviewData.endsAt,
    })
    .select()
    .single();
  if (payError) throw payError;

  // 8. Activate credits
  if (!isSwitch) {
    await activateBundleBenefits({
      userId,
      planKey:  targetPlan,
      startsAt: reviewData.startsAt,
      endsAt:   reviewData.endsAt,
    });
  }

  return { subscription, payment: payData as SubscriptionPayment };
}

// ─────────────────────────────────────────────────────────────────────────────
// WRITE: CONFIRM CARD PAYMENT
// ─────────────────────────────────────────────────────────────────────────────

export async function confirmCardPayment(params: {
  userId:         string;
  targetPlan:     PlanKey;
  autoRenew:      boolean;
  flwTxId:        string;
  flwReference:   string;
  cardLast4:      string;
  cardBrand:      string;
  flwToken?:      string;
  flwCustomerId?: string;
  cardExpiry?:    string;
}): Promise<{ subscription: Subscription; payment: SubscriptionPayment }> {
  const {
    userId, targetPlan, autoRenew,
    flwTxId, flwReference, cardLast4, cardBrand,
    flwToken, flwCustomerId, cardExpiry,
  } = params;

  // 1. Fetch fresh data from DB
  const currentSub = await getSubscription(userId);

  // 2. Compute fresh
  const reviewData = computeReviewAndPay({
    userId,
    targetPlan,
    currentSubscription: currentSub,
    walletBalance:       0,
    savedCard:           null,
  });

  const isSwitch = reviewData.paymentType === 'switch_lower_plan';

  // 3. Save card if provided
  if (flwToken && flwCustomerId && cardExpiry) {
    await saveCard({
      userId, flwToken, flwCustomerId,
      cardLast4, cardBrand, cardExpiry,
      expiresAt: parseCardExpiry(cardExpiry),
    });
  }

  // 4. Upsert subscription
  const subscriptionPayload: any = isSwitch
    ? {
        user_id:             userId,
        plan_name:           currentSub?.plan_name ?? targetPlan,
        status:              'active',
        starts_at:           reviewData.startsAt,
        ends_at:             reviewData.currentPlanEndsAt ?? reviewData.endsAt,
        auto_renew:          autoRenew,
        renew_from:          'card',
        scheduled_plan_name: targetPlan,
      }
    : {
        user_id:             userId,
        plan_name:           targetPlan,
        status:              'active',
        starts_at:           reviewData.startsAt,
        ends_at:             reviewData.endsAt,
        auto_renew:          autoRenew,
        renew_from:          'card',
        scheduled_plan_name: null,
      };

  const { data: subData, error: subError } = await supabase
    .from('subscriptions')
    .upsert(subscriptionPayload, { onConflict: 'user_id' })
    .select()
    .single();
  if (subError) throw subError;
  const subscription = subData as Subscription;

  // 5. Sync profiles
  await supabase
    .from('profiles')
    .update({
      active_plan_id:          isSwitch ? (currentSub?.plan_name ?? targetPlan) : targetPlan,
      subscription_expires_at: isSwitch ? reviewData.currentPlanEndsAt : reviewData.endsAt,
      auto_renewal:            autoRenew,
    })
    .eq('id', userId);

  // 6. Record payment
  const { data: payData, error: payError } = await supabase
    .from('subscription_payments')
    .insert({
      user_id:         userId,
      subscription_id: subscription.id,
      plan_name:       targetPlan,
      payment_type:    reviewData.paymentType,
      gross_amount:    reviewData.planPrice,
      credit_applied:  reviewData.creditApplied,
      amount_paid:     reviewData.totalToday,
      payment_method:  'card',
      card_last4:      cardLast4,
      card_brand:      cardBrand,
      flw_reference:   flwReference,
      flw_tx_id:       flwTxId,
      flw_status:      'successful',
      valid_from:      reviewData.startsAt,
      valid_to:        reviewData.endsAt,
    })
    .select()
    .single();
  if (payError) throw payError;

  // 7. Activate credits
  if (!isSwitch) {
    await activateBundleBenefits({
      userId,
      planKey:  targetPlan,
      startsAt: reviewData.startsAt,
      endsAt:   reviewData.endsAt,
    });
  }

  return { subscription, payment: payData as SubscriptionPayment };
}

// ─────────────────────────────────────────────────────────────────────────────
// WRITE: UPDATE AUTO-RENEW
// ─────────────────────────────────────────────────────────────────────────────

export async function updateAutoRenew(
  userId:     string,
  autoRenew:  boolean,
  renewFrom?: 'wallet' | 'card'
): Promise<void> {
  const update: any = { auto_renew: autoRenew };
  if (renewFrom) update.renew_from = renewFrom;
  const { error } = await supabase.from('subscriptions').update(update).eq('user_id', userId);
  if (error) throw error;
  await supabase.from('profiles').update({ auto_renewal: autoRenew }).eq('id', userId);
}

export async function updateRenewFrom(userId: string, renewFrom: 'wallet' | 'card'): Promise<void> {
  const { error } = await supabase.from('subscriptions').update({ renew_from: renewFrom }).eq('user_id', userId);
  if (error) throw error;
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

export function formatPlanName(key: PlanKey | string): string {
  return PLANS[key as PlanKey]?.name ?? key;
}

export function formatNaira(amount: number): string {
  return '₦' + amount.toLocaleString('en-NG');
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateShort(iso: string): string {
  return new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
}

export function daysLeft(endsAt: string): number {
  const diff = new Date(endsAt).getTime() - Date.now();
  return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
}

export function isCardExpiringSoon(expiresAt: string | null, endsAt: string): boolean {
  if (!expiresAt) return false;
  return new Date(expiresAt) < new Date(endsAt);
}

function parseCardExpiry(expiry: string): string {
  const [month, year] = expiry.split('/');
  const fullYear      = 2000 + parseInt(year, 10);
  const lastDay       = new Date(fullYear, parseInt(month, 10), 0);
  return lastDay.toISOString();
}