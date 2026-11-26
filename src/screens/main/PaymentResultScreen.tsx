// src/screens/main/PaymentResultScreen.tsx

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Clipboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, X, Clock, AlertTriangle } from 'lucide-react-native';
import {
  formatNaira,
  formatDateShort,
  PLANS,
  type PlanKey,
  type Subscription,
  type SubscriptionPayment,
} from '../../services/subscriptionService';

const GREEN = '#008102';
const GRAY  = '#6B7280';

const PLAN_BENEFITS: Record<PlanKey, string[]> = {
  starter:       ['1 Trending spot · 1 week', '5 Search Ads · 1 month'],
  grower:        ['1 Carousel slot · 1 month', '1 Trending spot · 1 month', '5 Search Ads · 1 month'],
  agri_pro:      ['1 Carousel slot · 1 month', '1 Trending spot · 1 month', '15 Search Ads · 1 month', 'Verified Seller Badge'],
  market_leader: ['3 Carousel slots · 1 month', '1 Trending spot · 1 month', '30 Search Ads · 1 month', 'Verified Seller Badge', '1 Push Notification Blast'],
};

export const PaymentResultScreen = ({ navigation, route }: any) => {
  const {
    result, paymentType, autoRenew, reference,
    payment, subscription,
  } = route.params;

  const planName        = route.params.planName as PlanKey;
  const isBoost         = route.params.isBoost ?? false;
  const boostData       = route.params.boostData;
  const planDisplayName = PLANS[planName]?.name ?? planName;
  const ref             = payment?.flw_reference ?? reference ?? '';
  const benefits        = PLAN_BENEFITS[planName] ?? [];

  const BOOST_LABELS: Record<string, string> = {
    carousel:  'Carousel',
    trending:  'Trending',
    search_ad: 'Search Ads',
  };

  const DURATION_LABELS: Record<string, string> = {
    '1_week':   '1 week',
    '1_month':  '1 month',
    '3_months': '3 months',
  };

  const handleDone = () => {
    navigation.reset({
      index: 0,
      routes: [{ name: 'Subscriptions' }],
    });
  };

  const handleBoost = () => {
    navigation.reset({
      index: 0,
      routes: [{ name: 'Subscriptions', params: { initialTab: 'boosts' } }],
    });
  };

  const handleTryAgain = () => navigation.goBack();

  // ── Success ──────────────────────────────────────────────────────────────

  if (result === 'success') {
        const getTitle = (): string => {
      if (isBoost && boostData) {
        return `${BOOST_LABELS[boostData.promotionType] ?? boostData.promotionType} is Live`;
      }
      switch (paymentType) {
        case 'new_plan':          return `${planDisplayName} is Active`;
        case 'upgrade':           return `Upgraded to ${planDisplayName}`;
        case 'renewal':           return `${planDisplayName} renewed`;
        case 'automatic_renewal': return `${planDisplayName} is active again`;
        case 'switch_lower_plan': return `Switch to ${planDisplayName} scheduled`;
        default:                  return `${planDisplayName} is Active`;
      }
    };

    const isScheduled = paymentType === 'switch_lower_plan';
    const isRenewal   = paymentType === 'renewal';

        const getSubtitle = (): string => {
      if (isBoost && boostData) {
        return `Active until ${boostData.endsAt}`;
      }
      if (isScheduled && subscription) {
        const currentName = PLANS[subscription.plan_name as PlanKey]?.name ?? '';
        return `Starts ${formatDateShort(subscription.ends_at)}. ${currentName} stays active until then.`;
      }
      if (subscription) {
        return `Now valid until ${formatDateShort(subscription.ends_at)}`;
      }
      return '';
    };

    const getAutoRenewLine = (): string | null => {
      if (!autoRenew || !payment || !subscription) return null;
      const method = payment.payment_method === 'card' && payment.card_last4
        ? `${payment.card_brand} .... ${payment.card_last4}`
        : 'your wallet';
      const renewPlanKey = (subscription.scheduled_plan_name ?? subscription.plan_name) as PlanKey;
      return `Auto-renew is on. ${formatNaira(PLANS[renewPlanKey]?.price ?? 0)} will be charged to ${method} on ${formatDateShort(subscription.ends_at)}.`;
    };

    const autoRenewLine = getAutoRenewLine();

    return (
      <SafeAreaView style={styles.safe}>
        <TouchableOpacity style={styles.closeBtn} onPress={handleDone}>
          <X size={24} color="#111827" />
        </TouchableOpacity>

        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.successBadge}>
            <Check size={32} color="#FFFFFF" strokeWidth={2.5} />
          </View>

          <Text style={styles.title}>{getTitle()}</Text>
          <Text style={styles.subtitle}>{getSubtitle()}</Text>

          {payment && (
            <Text style={styles.paymentLine}>
              {formatNaira(payment.amount_paid)} paid by{' '}
              {payment.payment_method === 'card' ? 'card' : payment.payment_method}
              {' · Ref '}{payment.flw_reference}
            </Text>
          )}

          {autoRenewLine && (
            <Text style={styles.autoRenewLine}>
              {autoRenewLine}{' '}
              <Text
                style={styles.manageLink}
                onPress={() => navigation.navigate('MyPlan')}
              >
                Manage
              </Text>
            </Text>
          )}

                {isBoost && boostData ? (
            <View style={styles.benefitsCard}>
              <Text style={styles.benefitsTitle}>What you boosted</Text>
              <View style={styles.benefitsRow}>
                <Text style={styles.benefitsItem}>
                  {BOOST_LABELS[boostData.promotionType]} · {DURATION_LABELS[boostData.planDuration]}
                </Text>
              </View>
              {boostData.amount > 0 && (
                <Text style={[styles.benefitsItem, { color: GRAY, fontSize: 13 }]}>
                  {formatNaira(boostData.amount)} paid
                </Text>
              )}
              {boostData.amount === 0 && (
                <Text style={[styles.benefitsItem, { color: GREEN, fontSize: 13 }]}>
                  Used plan credit · Free
                </Text>
              )}
            </View>
          ) : isScheduled ? (
            <View style={styles.benefitsCard}>
              <Text style={styles.benefitsTitle}>
                What changes on{' '}
                {subscription ? formatDateShort(subscription.ends_at) : ''}
              </Text>
              {benefits.map((b: string, i: number) => (
                <Text key={i} style={styles.benefitsItem}>{b}</Text>
              ))}
            </View>
          ) : isRenewal ? (
            <View style={styles.benefitsCard}>
              <Text style={styles.benefitsTitle}>Your benefits remain</Text>
              {benefits.map((b: string, i: number) => (
                <Text key={i} style={styles.benefitsItem}>{b}</Text>
              ))}
            </View>
          ) : (
            <View style={styles.benefitsCard}>
              <Text style={styles.benefitsTitle}>What you can use now</Text>
              {benefits.map((b: string, i: number) => (
                <View key={i} style={styles.benefitsRow}>
                  <Text style={styles.benefitsItem}>{b}</Text>
                  <TouchableOpacity onPress={handleBoost}>
                    <Text style={styles.useLink}>Use</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </ScrollView>

        <View style={styles.footer}>
          {!isRenewal && (
            <TouchableOpacity style={styles.primaryBtn} onPress={handleBoost}>
              <Text style={styles.primaryBtnText}>Boost a product</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={isRenewal ? styles.primaryBtn : styles.linkBtn}
            onPress={handleDone}
          >
            <Text style={isRenewal ? styles.primaryBtnText : styles.linkBtnText}>
              Done
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── Cancelled ────────────────────────────────────────────────────────────

  if (result === 'cancelled') {
    return (
      <SafeAreaView style={styles.safe}>
        <TouchableOpacity style={styles.closeBtn} onPress={handleDone}>
          <X size={24} color="#111827" />
        </TouchableOpacity>
        <View style={styles.centerContent}>
          <View style={styles.cancelledBadge}>
            <X size={32} color={GRAY} strokeWidth={2.5} />
          </View>
          <Text style={styles.title}>Payment cancelled</Text>
          <Text style={styles.subtitle}>
            You didn't complete the payment, so nothing was bought
          </Text>
          <TouchableOpacity onPress={() => Clipboard.setString(ref)}>
            <Text style={styles.refText}>Ref {ref}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.footer}>
          <TouchableOpacity style={styles.primaryBtn} onPress={handleTryAgain}>
            <Text style={styles.primaryBtnText}>Try again</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.linkBtn} onPress={handleDone}>
            <Text style={styles.linkBtnText}>Done</Text>
          </TouchableOpacity>
          <Text style={styles.notifyText}>
            We'll notify you as soon as it's confirmed.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // ── Failed ───────────────────────────────────────────────────────────────

  if (result === 'failed') {
    return (
      <SafeAreaView style={styles.safe}>
        <TouchableOpacity style={styles.closeBtn} onPress={handleDone}>
          <X size={24} color="#111827" />
        </TouchableOpacity>
        <View style={styles.centerContent}>
          <View style={styles.failedBadge}>
            <AlertTriangle size={32} color="#DC2626" strokeWidth={2} />
          </View>
          <Text style={styles.title}>Payment didn't go through</Text>
          <Text style={styles.subtitle}>
            Nothing has changed on your account. If money was taken from your bank, it should be returned automatically. If it isn't, contact us with the reference below
          </Text>
          <TouchableOpacity onPress={() => Clipboard.setString(ref)}>
            <Text style={styles.refText}>Ref {ref}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.footer}>
          <TouchableOpacity style={styles.primaryBtn} onPress={handleTryAgain}>
            <Text style={styles.primaryBtnText}>Try again</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.supportBtn}
            onPress={() => navigation.navigate('HelpSupport')}
          >
            <Text style={styles.supportBtnText}>Contact Support</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.linkBtn} onPress={handleDone}>
            <Text style={styles.linkBtnText}>Done</Text>
          </TouchableOpacity>
          <Text style={styles.notifyText}>
            We'll notify you as soon as it's confirmed.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // ── Pending ──────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={styles.safe}>
      <TouchableOpacity style={styles.closeBtn} onPress={handleDone}>
        <X size={24} color="#111827" />
      </TouchableOpacity>
      <View style={styles.centerContent}>
        <View style={styles.pendingBadge}>
          <Clock size={32} color="#D97706" strokeWidth={2} />
        </View>
        <Text style={styles.title}>We're confirming your payment</Text>
        <Text style={styles.subtitle}>
          This can take a minute, especially on a slow connection. If money has left your account, we'll finish setting up your plan. Please don't pay again.
        </Text>
        <TouchableOpacity onPress={() => Clipboard.setString(ref)}>
          <Text style={styles.refText}>Ref {ref}</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.footer}>
        <TouchableOpacity style={styles.primaryBtn} onPress={handleTryAgain}>
          <Text style={styles.primaryBtnText}>Check again</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.linkBtn}
          onPress={() => navigation.navigate('Subscriptions')}
        >
          <Text style={styles.linkBtnText}>Back to Subscriptions</Text>
        </TouchableOpacity>
        <Text style={styles.notifyText}>
          We'll notify you as soon as it's confirmed.
        </Text>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe:           { flex: 1, backgroundColor: '#FFFFFF' },
  closeBtn:       { alignSelf: 'flex-end', padding: 16 },
  scroll:         { flexGrow: 1, alignItems: 'center', paddingHorizontal: 32, paddingTop: 8 },
  centerContent:  { flex: 1, alignItems: 'center', paddingHorizontal: 32, paddingTop: 16 },
  successBadge:   { width: 80, height: 80, borderRadius: 40, backgroundColor: GREEN, justifyContent: 'center', alignItems: 'center', marginBottom: 24 },
  cancelledBadge: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center', marginBottom: 24 },
  failedBadge:    { width: 80, height: 80, borderRadius: 40, backgroundColor: '#FEE2E2', justifyContent: 'center', alignItems: 'center', marginBottom: 24 },
  pendingBadge:   { width: 80, height: 80, borderRadius: 40, backgroundColor: '#FEF3C7', justifyContent: 'center', alignItems: 'center', marginBottom: 24 },
  title:          { fontSize: 24, fontWeight: '700', color: '#111827', textAlign: 'center', marginBottom: 10 },
  subtitle:       { fontSize: 14, color: GRAY, textAlign: 'center', lineHeight: 21, marginBottom: 12 },
  paymentLine:    { fontSize: 13, color: GRAY, textAlign: 'center', marginBottom: 8, textDecorationLine: 'line-through' },
  autoRenewLine:  { fontSize: 13, color: GRAY, textAlign: 'center', lineHeight: 19, marginBottom: 20, paddingHorizontal: 8 },
  manageLink:     { color: GREEN, fontWeight: '700' },
  refText:        { fontSize: 13, color: GRAY, textDecorationLine: 'underline', marginTop: 8 },
  benefitsCard:   { width: '100%', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 16, marginTop: 20 },
  benefitsTitle:  { fontSize: 15, fontWeight: '700', color: '#111827', marginBottom: 12 },
  benefitsRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  benefitsItem:   { fontSize: 14, color: '#374151', marginBottom: 10 },
  useLink:        { fontSize: 14, fontWeight: '700', color: GREEN },
  footer:         { padding: 24, paddingBottom: 32, gap: 12 },
  primaryBtn:     { height: 56, backgroundColor: GREEN, borderRadius: 28, justifyContent: 'center', alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  linkBtn:        { height: 44, justifyContent: 'center', alignItems: 'center' },
  linkBtnText:    { fontSize: 16, fontWeight: '700', color: GREEN },
  supportBtn:     { height: 52, backgroundColor: '#F3F4F6', borderRadius: 26, justifyContent: 'center', alignItems: 'center' },
  supportBtnText: { fontSize: 16, fontWeight: '600', color: GREEN },
  notifyText:     { fontSize: 12, color: GRAY, textAlign: 'center' },
});