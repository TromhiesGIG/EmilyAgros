// src/screens/main/ReviewAndPayScreen.tsx

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, ChevronDown, ChevronUp, Check } from 'lucide-react-native';
import { useAuth } from '../../providers/AuthProvider';
import {
  computeReviewAndPay,
  paySubscriptionWithWallet,
  formatNaira,
  formatDateShort,
  PLANS,
  type PlanKey,
  type ReviewAndPayData,
} from '../../services/subscriptionService';

const GREEN = '#008102';
const GRAY  = '#6B7280';

const PLAN_BENEFITS: Record<PlanKey, string[]> = {
  starter:       ['1 Trending spot · 1 week', '5 Search Ads · 1 month'],
  grower:        ['1 Carousel slot · 1 month', '1 Trending spot · 1 month', '5 Search Ads · 1 month'],
  agri_pro:      ['1 Carousel slot · 1 month', '1 Trending spot · 1 month', '15 Search Ads · 1 month', 'Verified Seller Badge'],
  market_leader: ['3 Carousel slots · 1 month', '1 Trending spot · 1 month', '30 Search Ads · 1 month', 'Verified Seller Badge', '1 Push Notification Blast'],
};

export const ReviewAndPayScreen = ({ navigation, route }: any) => {
  const { user } = useAuth();
  const { targetPlan, currentSubscription, walletBalance } = route.params;
  const targetPlanKey = targetPlan as PlanKey;

  const reviewData: ReviewAndPayData = computeReviewAndPay({
    userId:              user?.id ?? '',
    targetPlan:          targetPlanKey,
    currentSubscription,
    walletBalance,
    savedCard:           null,
  });

  const [payWith, setPayWith]           = useState<'wallet' | 'card'>(
    walletBalance >= reviewData.totalToday ? 'wallet' : 'card'
  );
  const [autoRenew, setAutoRenew]       = useState(true);
  const [benefitsOpen, setBenefitsOpen] = useState(true);
  const [loading, setLoading]           = useState(false);

  const planName    = PLANS[targetPlanKey].name;
  const planPrice   = PLANS[targetPlanKey].price;
  const benefits    = PLAN_BENEFITS[targetPlanKey];
  const walletShort = walletBalance < reviewData.totalToday;

  const getPageTitle = (): string => {
    switch (reviewData.paymentType) {
      case 'new_plan':          return 'Confirm your plan';
      case 'upgrade':           return 'Confirm your upgrade';
      case 'renewal':           return 'Confirm your renewal';
      case 'switch_lower_plan': return 'Confirm your switch';
      default:                  return 'Review and Pay';
    }
  };

  const getAutoRenewText = (): string => {
    if (!autoRenew) {
      return `Your plan will end on ${formatDateShort(reviewData.endsAt)}. We'll remind you before it does.`;
    }
    return `Renews on ${formatDateShort(reviewData.nextChargeDate ?? reviewData.endsAt)} for ${formatNaira(planPrice)}. You can turn it off anytime in YOUR PLAN. Renewal uses the card you save or your wallet`;
  };

  const getInfoBannerText = (): string | null => {
    switch (reviewData.paymentType) {
      case 'upgrade': {
        const currentName = PLANS[currentSubscription.plan_name as PlanKey]?.name ?? '';
        const unusedDays  = Math.round(
          (new Date(currentSubscription.ends_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
        );
        return `${planName} replaces ${currentName} today. Your unused ${currentName} benefits are replaced by ${planName}'s. The credit for your ${unusedDays} unused days is shown above.`;
      }
      case 'switch_lower_plan': {
        const currentName = PLANS[currentSubscription.plan_name as PlanKey]?.name ?? '';
        if (autoRenew) {
          return `You keep ${currentName} until ${formatDateShort(reviewData.currentPlanEndsAt!)}. From then ${planName} renews at ${formatNaira(planPrice)} every 30 days. Nothing is charged today.`;
        }
        return `You keep ${currentName} until ${formatDateShort(reviewData.currentPlanEndsAt!)}. ${planName} begins when ${currentName} ends.`;
      }
      case 'renewal':
        return `Your remaining days are kept. Your new benefits start on ${formatDateShort(reviewData.startsAt)}.`;
      default:
        return null;
    }
  };

  const infoBanner = getInfoBannerText();

  const handlePay = async () => {
    if (!user) return;

    if (payWith === 'card') {
      navigation.navigate('PaymentGateway', {
        reviewData,
        targetPlan: targetPlanKey,
        autoRenew,
        userEmail: user.email ?? '',
        });
      return;
    }

    if (walletBalance < reviewData.totalToday) return;

    setLoading(true);
    try {
     const { subscription, payment } = await paySubscriptionWithWallet({
            userId:     user.id,
            targetPlan: targetPlanKey,
            autoRenew,
            });
      navigation.replace('PaymentResult', {
        result:      'success',
        paymentType: reviewData.paymentType,
        planName:    targetPlanKey,
        payment,
        subscription,
        autoRenew,
      });
    } catch {
      navigation.replace('PaymentResult', {
        result:      'failed',
        paymentType: reviewData.paymentType,
        planName:    targetPlanKey,
        reference:   null,
      });
    } finally {
      setLoading(false);
    }
  };

  const isSwitch    = reviewData.paymentType === 'switch_lower_plan';
  const totalToday  = isSwitch && autoRenew ? 0 : reviewData.totalToday;
  const buttonLabel = isSwitch && autoRenew
    ? 'Confirm switch'
    : `Pay  ${formatNaira(totalToday)}`;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <ArrowLeft size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Review and Pay</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.pageTitle}>{getPageTitle()}</Text>

        {/* Dates card */}
        <View style={styles.card}>
          {isSwitch ? (
            <>
              <Row label={planName}              value="30 days" />
              <Row label="Current plan stays active until" value={formatDateShort(reviewData.currentPlanEndsAt!)} gray />
              <Row label={`${planName} Starts`}  value={formatDateShort(reviewData.startsAt)} gray />
              <Row label="Ends"                  value={`${formatDateShort(reviewData.endsAt)} (30 days)`} gray />
            </>
          ) : reviewData.paymentType === 'renewal' ? (
            <>
              <Row label={planName}           value="30 days" />
              <Row label="Current plan ends"  value={formatDateShort(reviewData.currentPlanEndsAt!)} gray />
              <Row label="New plan starts"    value={formatDateShort(reviewData.startsAt)} gray />
              <Row label="Ends"               value={`${formatDateShort(reviewData.endsAt)} (30 days)`} gray />
            </>
          ) : (
            <>
              <Row label={planName} value="30 days" />
              <Row label="Starts"   value={`Today, ${formatDateShort(new Date().toISOString())}`} gray />
              <Row label="Ends"     value={`${formatDateShort(reviewData.endsAt)} (30 days)`} gray />
            </>
          )}
        </View>

        {/* Pricing card */}
        <View style={styles.card}>
          <Row label={planName} value={formatNaira(planPrice)} />
          {reviewData.creditApplied > 0 && currentSubscription && (
            <Row
              label={`${PLANS[currentSubscription.plan_name as PlanKey]?.name ?? ''} Credit (${Math.round((new Date(currentSubscription.ends_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24))} unused days)`}
              value={`- ${formatNaira(reviewData.creditApplied)}`}
              green
            />
          )}
          <View style={styles.divider} />
          <Row
            label="Total today"
            value={formatNaira(isSwitch && autoRenew ? 0 : reviewData.totalToday)}
            bold
          />
          {isSwitch && autoRenew && reviewData.nextChargeDate && (
            <Row
              label="Next charge"
              value={formatDateShort(reviewData.nextChargeDate)}
              gray
            />
          )}
        </View>

        {/* Pay with — only show when there is something to pay today */}
        {(!isSwitch || !autoRenew) && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Pay with</Text>
            <TouchableOpacity
              style={styles.payOption}
              onPress={() => setPayWith('wallet')}
            >
              <View style={[styles.radio, payWith === 'wallet' && styles.radioSelected]}>
                {payWith === 'wallet' && <View style={styles.radioDot} />}
              </View>
              <Text style={styles.payOptionText}>Wallet</Text>
              <Text style={styles.payOptionBalance}>{formatNaira(walletBalance)}</Text>
              {walletShort && (
                <TouchableOpacity onPress={() => navigation.navigate('WalletRecharge')}>
                  <Text style={styles.topUpText}>Top Up</Text>
                </TouchableOpacity>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.payOption}
              onPress={() => setPayWith('card')}
            >
              <View style={[styles.radio, payWith === 'card' && styles.radioSelected]}>
                {payWith === 'card' && <View style={styles.radioDot} />}
              </View>
              <Text style={styles.payOptionText}>Card or bank transfer</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Auto-renew */}
        <View style={styles.card}>
          <View style={styles.autoRenewRow}>
            <Text style={styles.autoRenewLabel}>Auto-renew</Text>
            <Text style={styles.autoRenewState}>{autoRenew ? 'On' : 'Off'}</Text>
            <Switch
              value={autoRenew}
              onValueChange={setAutoRenew}
              trackColor={{ false: '#E5E7EB', true: GREEN }}
              thumbColor="#FFFFFF"
            />
          </View>
          <Text style={styles.autoRenewText}>{getAutoRenewText()}</Text>
        </View>

        {/* Info banner */}
        {infoBanner && (
          <View style={styles.infoBanner}>
            <Text style={styles.infoBannerText}>{infoBanner}</Text>
          </View>
        )}

        {/* What you'll get */}
        <TouchableOpacity
          style={styles.benefitsHeader}
          onPress={() => setBenefitsOpen(v => !v)}
        >
          <Text style={styles.benefitsTitle}>What you'll get</Text>
          {benefitsOpen
            ? <ChevronUp size={18} color="#111827" />
            : <ChevronDown size={18} color="#111827" />}
        </TouchableOpacity>
        {benefitsOpen && (
          <View style={styles.benefitsList}>
            {benefits.map((b, i) => (
              <View key={i} style={styles.benefitRow}>
                <Check size={16} color={GREEN} strokeWidth={2.5} />
                <Text style={styles.benefitText}>{b}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.legalRow}>
          <Text style={styles.legalText}>Secure Payment</Text>
          <Text style={styles.legalDot}> · </Text>
          <TouchableOpacity>
            <Text style={styles.legalLink}>Subscription Terms</Text>
          </TouchableOpacity>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Footer */}
      <View style={styles.footer}>
        <View style={styles.footerLeft}>
          <Text style={styles.footerLabel}>Total today</Text>
          <Text style={styles.footerAmount}>
            {formatNaira(isSwitch && autoRenew ? 0 : reviewData.totalToday)}
          </Text>
        </View>
        <TouchableOpacity
          style={[
            styles.payBtn,
            (loading || (payWith === 'wallet' && walletShort && !isSwitch)) &&
              styles.payBtnDisabled,
          ]}
          onPress={handlePay}
          disabled={loading || (payWith === 'wallet' && walletShort && !isSwitch)}
          activeOpacity={0.85}
        >
          {loading
            ? <ActivityIndicator color="#FFFFFF" />
            : <Text style={styles.payBtnText}>{buttonLabel}</Text>}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

interface RowProps {
  label: string;
  value: string;
  gray?:  boolean;
  green?: boolean;
  bold?:  boolean;
}

const Row = ({ label, value, gray, green, bold }: RowProps) => (
  <View style={rowStyles.row}>
    <Text style={[
      rowStyles.label,
      gray  && rowStyles.grayText,
      green && rowStyles.greenText,
      bold  && rowStyles.boldText,
    ]}>
      {label}
    </Text>
    <Text style={[
      rowStyles.value,
      gray  && rowStyles.grayText,
      green && rowStyles.greenText,
      bold  && rowStyles.boldText,
    ]}>
      {value}
    </Text>
  </View>
);

const rowStyles = StyleSheet.create({
  row:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 },
  label:     { fontSize: 14, color: '#111827' },
  value:     { fontSize: 14, color: '#111827' },
  grayText:  { color: '#6B7280' },
  greenText: { color: GREEN },
  boldText:  { fontWeight: '700' },
});

const styles = StyleSheet.create({
  safe:             { flex: 1, backgroundColor: '#FFFFFF' },
  header:           { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  headerTitle:      { fontSize: 18, fontWeight: '700', color: '#111827' },
  scroll:           { padding: 20 },
  pageTitle:        { fontSize: 22, fontWeight: '700', color: '#111827', marginBottom: 20 },
  card:             { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 16, marginBottom: 12 },
  cardTitle:        { fontSize: 15, fontWeight: '700', color: '#111827', marginBottom: 12 },
  divider:          { height: 1, backgroundColor: '#F3F4F6', marginVertical: 8 },
  payOption:        { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  payOptionText:    { flex: 1, fontSize: 14, color: '#111827' },
  payOptionBalance: { fontSize: 14, color: GRAY },
  topUpText:        { fontSize: 14, fontWeight: '700', color: GREEN },
  radio:            { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: '#9CA3AF', justifyContent: 'center', alignItems: 'center' },
  radioSelected:    { borderColor: GREEN },
  radioDot:         { width: 12, height: 12, borderRadius: 6, backgroundColor: GREEN },
  autoRenewRow:     { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  autoRenewLabel:   { flex: 1, fontSize: 15, fontWeight: '700', color: '#111827' },
  autoRenewState:   { fontSize: 14, color: GRAY, marginRight: 8 },
  autoRenewText:    { fontSize: 13, color: GRAY, lineHeight: 19 },
  infoBanner:       { backgroundColor: '#EFF6FF', borderRadius: 10, padding: 14, marginBottom: 12 },
  infoBannerText:   { fontSize: 13, color: '#1D4ED8', lineHeight: 19 },
  benefitsHeader:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
  benefitsTitle:    { fontSize: 15, fontWeight: '700', color: '#111827' },
  benefitsList:     { gap: 10, marginBottom: 16 },
  benefitRow:       { flexDirection: 'row', alignItems: 'center', gap: 10 },
  benefitText:      { fontSize: 14, color: '#374151' },
  legalRow:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  legalText:        { fontSize: 12, color: GRAY },
  legalDot:         { fontSize: 12, color: GRAY },
  legalLink:        { fontSize: 12, color: GRAY, textDecorationLine: 'underline' },
  footer:           { flexDirection: 'row', alignItems: 'center', padding: 16, paddingBottom: 24, borderTopWidth: 1, borderTopColor: '#F3F4F6', backgroundColor: '#FFFFFF', gap: 16 },
  footerLeft:       { flex: 1 },
  footerLabel:      { fontSize: 12, color: GRAY, marginBottom: 2 },
  footerAmount:     { fontSize: 16, fontWeight: '700', color: '#111827' },
  payBtn:           { flex: 2, height: 56, backgroundColor: GREEN, borderRadius: 28, justifyContent: 'center', alignItems: 'center' },
  payBtnDisabled:   { backgroundColor: '#9CA3AF' },
  payBtnText:       { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});