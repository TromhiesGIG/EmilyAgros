import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  RefreshControl,
  Switch,
  SectionList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, ChevronRight, X } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../providers/AuthProvider';
import {
  getSubscription,
  getSavedCard,
  getWalletBalance,
  getPaymentHistory,
  getBenefitUsage,
  updateAutoRenew,
  updateRenewFrom,
  removeSavedCard,
  formatNaira,
  formatDate,
  formatDateShort,
  daysLeft,
  isCardExpiringSoon,
  PLANS,
  type Subscription,
  type SavedCard,
  type SubscriptionPayment,
  type BenefitUsage,
  type PlanKey,
} from '../../services/subscriptionService';

import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';

const GREEN = '#008102';
const GRAY  = '#6B7280';

interface Props {
  navigation: any;
}

export const MyPlanScreen = ({ navigation }: Props) => {
  const { user } = useAuth();

  const [subscription, setSubscription]     = useState<Subscription | null>(null);
  const [savedCard, setSavedCard]           = useState<SavedCard | null>(null);
  const [walletBalance, setWalletBalance]   = useState(0);
  const [payments, setPayments]             = useState<SubscriptionPayment[]>([]);
  const [loading, setLoading]               = useState(true);
  const [refreshing, setRefreshing]         = useState(false);
  const [autoRenewSheet, setAutoRenewSheet] = useState(false);
  const [renewFromSheet, setRenewFromSheet] = useState(false);
  const [receiptSheet, setReceiptSheet]     = useState<SubscriptionPayment | null>(null);
  const [benefitUsage, setBenefitUsage]           = useState<BenefitUsage | null>(null);
const [updatingAutoRenew, setUpdatingAutoRenew] = useState(false);
const [updatingRenewFrom, setUpdatingRenewFrom] = useState(false);

  useFocusEffect(useCallback(() => {
    fetchAll();
  }, [user]));

  const fetchAll = async (isRefresh = false) => {
    if (!user) return;
    if (isRefresh) setRefreshing(true); else setLoading(true);
    try {
      const [sub, card, bal, hist, usage] = await Promise.all([
            getSubscription(user.id),
            getSavedCard(user.id),
            getWalletBalance(user.id),
            getPaymentHistory(user.id),
            getBenefitUsage(user.id),
            ]);
            setSubscription(sub);
            setSavedCard(card);
            setWalletBalance(bal);
            setPayments(hist);
            setBenefitUsage(usage);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // ── Derived state ────────────────────────────────────────────────────────

  const planState = (() => {
    if (!subscription) return 'free';
    if (subscription.status === 'ended') return 'ended';
    const days = daysLeft(subscription.ends_at);
    if (days <= 3) return 'expiring';
    return 'active';
  })();

  const planName = subscription
    ? PLANS[subscription.plan_name]?.name ?? subscription.plan_name
    : 'Free';

  const days = subscription ? daysLeft(subscription.ends_at) : 0;

  const progressPct = subscription
    ? Math.max(0, Math.min(1, days / 30))
    : 0;

  const cardExpiring = savedCard && subscription
    ? isCardExpiringSoon(savedCard.expires_at, subscription.ends_at)
    : false;

  const walletLow = subscription
    ? walletBalance < PLANS[subscription.plan_name]?.price
    : false;

  const renewFailed = subscription?.renew_failed_at != null;

  // ── Auto-renew toggle ────────────────────────────────────────────────────

  const handleAutoRenewToggle = () => {
    if (!subscription) return;
    if (subscription.auto_renew) {
      setAutoRenewSheet(true);
    } else {
      confirmTurnOnAutoRenew();
    }
  };

  const confirmTurnOnAutoRenew = async () => {
    if (!user) return;
    setUpdatingAutoRenew(true);
    try {
      await updateAutoRenew(user.id, true);
      await fetchAll();
    } catch (e) {
      console.error(e);
    } finally {
      setUpdatingAutoRenew(false);
    }
  };

  const confirmTurnOffAutoRenew = async () => {
    if (!user) return;
    setAutoRenewSheet(false);
    setUpdatingAutoRenew(true);
    try {
      await updateAutoRenew(user.id, false);
      await fetchAll();
    } catch (e) {
      console.error(e);
    } finally {
      setUpdatingAutoRenew(false);
    }
  };

  // ── Renew from ───────────────────────────────────────────────────────────

  const handleRenewFromChange = async (value: 'wallet' | 'card') => {
    if (!user) return;
    setUpdatingRenewFrom(true);
    try {
      await updateRenewFrom(user.id, value);
      await fetchAll();
    } catch (e) {
      console.error(e);
    } finally {
      setUpdatingRenewFrom(false);
      setRenewFromSheet(false);
    }
  };

  const handleRemoveCard = async () => {
    if (!user || !savedCard) return;
    try {
      await removeSavedCard(savedCard.id, user.id);
      setSavedCard(null);
      setRenewFromSheet(false);
    } catch (e) {
      console.error(e);
    }
  };

  // ── Payment history grouped by month ─────────────────────────────────────

  const groupedPayments = (() => {
    const map: Record<string, SubscriptionPayment[]> = {};
    payments.forEach(p => {
      const key = new Date(p.created_at).toLocaleDateString('en-NG', {
        month: 'long',
        year:  'numeric',
      });
      if (!map[key]) map[key] = [];
      map[key].push(p);
    });
    return Object.entries(map).map(([title, data]) => ({ title, data }));
  })();

  const getPaymentLabel = (p: SubscriptionPayment): string => {
    switch (p.payment_type) {
      case 'new_plan':          return `New plan: ${PLANS[p.plan_name as PlanKey]?.name ?? p.plan_name}`;
      case 'upgrade':           return `Upgrade to ${PLANS[p.plan_name as PlanKey]?.name ?? p.plan_name}`;
      case 'renewal':           return `${PLANS[p.plan_name as PlanKey]?.name ?? p.plan_name} renewal`;
      case 'automatic_renewal': return `${PLANS[p.plan_name as PlanKey]?.name ?? p.plan_name} renewal`;
      case 'switch_lower_plan': return `Switch to ${PLANS[p.plan_name as PlanKey]?.name ?? p.plan_name}`;
      default:                  return p.plan_name;
    }
  };

  const getPaymentMethod = (p: SubscriptionPayment): string => {
    if (p.payment_method === 'card' && p.card_last4) {
      return `${p.card_brand} .... ${p.card_last4}`;
    }
    if (p.payment_method === 'bank_transfer') return 'Bank transfer';
    return 'Wallet';
  };

  // ── Auto-renew description ───────────────────────────────────────────────

  const getAutoRenewDescription = (): string => {
    if (!subscription) return '';
    if (!subscription.auto_renew) {
      return `Off. Your plan ends on ${formatDateShort(subscription.ends_at)}. Turn on to keep it going.`;
    }
    if (renewFailed) {
      const retryDate1 = new Date(subscription.renew_failed_at!);
      retryDate1.setDate(retryDate1.getDate() + 1);
      const retryDate2 = new Date(subscription.renew_failed_at!);
      retryDate2.setDate(retryDate2.getDate() + 3);
      return `We couldn't take ${formatNaira(PLANS[subscription.plan_name]?.price ?? 0)} on ${formatDateShort(subscription.renew_failed_at!)}. We'll try again on ${formatDateShort(retryDate1.toISOString())} and ${formatDateShort(retryDate2.toISOString())}`;
    }
    if (cardExpiring && subscription.renew_from === 'card') {
      return `Your card expires before ${formatDateShort(subscription.ends_at)}. Update it or switch to your Wallet so your plan can renew.`;
    }
    if (walletLow && subscription.renew_from === 'wallet') {
      return `Your Wallet has ${formatNaira(walletBalance)}. Add ${formatNaira((PLANS[subscription.plan_name]?.price ?? 0) - walletBalance)} before ${formatDateShort(subscription.ends_at)} so your plan can renew`;
    }
    const renewFrom = subscription.renew_from === 'card' && savedCard
      ? `${savedCard.card_brand} .... ${savedCard.card_last4}`
      : 'Wallet';
    return `Renews ${formatDateShort(subscription.ends_at)} for ${formatNaira(PLANS[subscription.plan_name]?.price ?? 0)} with ${renewFrom}`;
  };

  const getAutoRenewBannerType = (): 'warning' | 'error' | null => {
    if (!subscription?.auto_renew) return null;
    if (renewFailed) return 'error';
    if (cardExpiring || walletLow) return 'warning';
    return null;
  };

  const bannerType = getAutoRenewBannerType();

  // ── Benefit action label ─────────────────────────────────────────────────

  const getBenefitAction = (benefit: string): string => {
    if (planState === 'ended') return 'Expired';
    if (benefit.includes('Trending') && benefit.includes('running')) return 'View';
    return 'Use';
  };

  const handleShareReceipt = async (payment: SubscriptionPayment) => {
  const planLabel = PLANS[payment.plan_name as PlanKey]?.name ?? payment.plan_name;
  const method    = payment.payment_method === 'card' && payment.card_last4
    ? `${payment.card_brand} .... ${payment.card_last4}`
    : payment.payment_method === 'bank_transfer'
    ? 'Bank transfer'
    : 'Wallet';

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body {
          font-family: -apple-system, sans-serif;
          padding: 40px;
          color: #111827;
          max-width: 480px;
          margin: 0 auto;
        }
        .header {
          text-align: center;
          margin-bottom: 32px;
        }
        .logo {
          font-size: 24px;
          font-weight: 800;
          color: #008102;
          margin-bottom: 8px;
        }
        .status {
          font-size: 13px;
          font-weight: 700;
          color: #008102;
          text-transform: uppercase;
          letter-spacing: 1px;
        }
        .amount {
          font-size: 40px;
          font-weight: 800;
          color: #111827;
          margin: 8px 0;
        }
        .plan-label {
          font-size: 15px;
          color: #6B7280;
        }
        .divider {
          height: 1px;
          background: #E5E7EB;
          margin: 24px 0;
        }
        .row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 8px 0;
          font-size: 14px;
        }
        .row-label { color: #6B7280; }
        .row-value { color: #111827; font-weight: 500; text-align: right; }
        .row-value.green { color: #008102; }
        .row-value.bold { font-weight: 700; font-size: 15px; }
        .footer {
          margin-top: 40px;
          text-align: center;
          font-size: 12px;
          color: #111827;
        }
        .box {
          border: 1px solid #E5E7EB;
          border-radius: 12px;
          padding: 20px;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="logo">EmilyAgros</div>
        <div class="status">Payment Confirmed</div>
        <div class="amount">&#8358;${payment.amount_paid.toLocaleString()}</div>
        <div class="plan-label">${planLabel} Plan</div>
      </div>

      <div class="box">
        <div class="row">
          <span class="row-label">${planLabel}, 30 days</span>
          <span class="row-value">&#8358;${payment.gross_amount.toLocaleString()}</span>
        </div>
        ${payment.credit_applied > 0 ? `
        <div class="row">
          <span class="row-label">Credit applied</span>
          <span class="row-value green">- &#8358;${payment.credit_applied.toLocaleString()}</span>
        </div>
        ` : ''}
        <div style="height:1px;background:#E5E7EB;margin:8px 0;"></div>
        <div class="row">
          <span class="row-label" style="font-weight:700;color:#111827;">Total paid</span>
          <span class="row-value bold">&#8358;${payment.amount_paid.toLocaleString()}</span>
        </div>
        <div class="divider"></div>
        <div class="row">
          <span class="row-label">Valid</span>
          <span class="row-value">${formatDateShort(payment.valid_from)} to ${formatDate(payment.valid_to)}</span>
        </div>
        <div class="row">
          <span class="row-label">Date</span>
          <span class="row-value">${new Date(payment.created_at).toLocaleString('en-NG', {
            day: 'numeric', month: 'short', year: 'numeric',
            hour: 'numeric', minute: '2-digit',
          })}</span>
        </div>
        <div class="row">
          <span class="row-label">Payment method</span>
          <span class="row-value">${method}</span>
        </div>
        <div class="row">
          <span class="row-label">Reference</span>
          <span class="row-value">${payment.flw_reference ?? ''}</span>
        </div>
      </div>

      <div class="footer">
        EmilyAgros Nigerian Agricultural Marketplace<br>
        Thank you for your subscription.
      </div>
    </body>
    </html>
  `;

  try {
    const { uri } = await Print.printToFileAsync({ html, base64: false });
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: 'Share Receipt',
        UTI: 'com.adobe.pdf',
      });
    }
  } catch (e) {
    console.error('PDF error:', e);
  }
};

const handleCopyReference = async (reference: string | null) => {
  if (!reference) return;
  await Clipboard.setStringAsync(reference);
};

  // ── Render ───────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <ArrowLeft size={24} color="#111827" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>My Plan</Text>
          <View style={{ width: 24 }} />
        </View>
        <ActivityIndicator size="large" color={GREEN} style={{ marginTop: 60 }} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <ArrowLeft size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Plan</Text>
        <View style={{ width: 24 }} />
      </View>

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
        {/* Plan status card */}
        <View style={styles.planCard}>
          <View style={styles.planCardTop}>
            <Text style={styles.planCardName}>{planName}</Text>
            {planState === 'ended' ? (
              <View style={styles.endedBadge}>
                <Text style={styles.endedBadgeText}>Ended</Text>
              </View>
            ) : (
              <View style={styles.activeBadge}>
                <Text style={styles.activeBadgeText}>Active</Text>
              </View>
            )}
          </View>
          {subscription && (
            <>
              <Text style={styles.planCardDates}>
                {formatDateShort(subscription.starts_at)} →{' '}
                {formatDateShort(subscription.ends_at)}
              </Text>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${progressPct * 100}%` },
                    planState === 'ended' && styles.progressFillEnded,
                  ]}
                />
              </View>
              <Text style={styles.progressLabel}>
                {planState === 'ended' ? 'Ended' : `${days} days left`}
              </Text>
            </>
          )}
        </View>

        {/* Auto-renew card */}
        {subscription && (
          <View style={styles.card}>
            <View style={styles.autoRenewRow}>
              <Text style={styles.autoRenewLabel}>Auto-renew</Text>
              {planState === 'ended' ? (
                <Text style={styles.autoRenewOffLabel}>
                  Auto-renew is off because your plan ended
                </Text>
              ) : (
                <>
                  <Text style={[
                    styles.autoRenewState,
                    { color: subscription.auto_renew ? '#111827' : GRAY },
                  ]}>
                    {subscription.auto_renew ? 'On' : 'Off'}
                  </Text>
                  {updatingAutoRenew
                    ? <ActivityIndicator size="small" color={GREEN} />
                    : (
                      <Switch
                        value={subscription.auto_renew}
                        onValueChange={handleAutoRenewToggle}
                        trackColor={{ false: '#E5E7EB', true: GREEN }}
                        thumbColor="#FFFFFF"
                      />
                    )}
                </>
              )}
            </View>

            {planState !== 'ended' && bannerType && (
              <View style={[
                styles.banner,
                bannerType === 'error' ? styles.bannerError : styles.bannerWarning,
              ]}>
                <Text style={[
                  styles.bannerText,
                  bannerType === 'error' ? styles.bannerTextError : styles.bannerTextWarning,
                ]}>
                  {getAutoRenewDescription()}
                </Text>
                {renewFailed && (
                  <TouchableOpacity
                    onPress={() => navigation.navigate('ReviewAndPay', {
                      targetPlan:          subscription.plan_name,
                      currentSubscription: subscription,
                      walletBalance,
                    })}
                  >
                    <Text style={styles.bannerAction}>Fix payment</Text>
                  </TouchableOpacity>
                )}
                {cardExpiring && subscription.renew_from === 'card' && (
                  <TouchableOpacity onPress={() => setRenewFromSheet(true)}>
                    <Text style={styles.bannerAction}>Update card</Text>
                  </TouchableOpacity>
                )}
                {walletLow && subscription.renew_from === 'wallet' && (
                  <TouchableOpacity onPress={() => navigation.navigate('WalletRecharge')}>
                    <Text style={styles.bannerAction}>Top Up</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {planState !== 'ended' && !bannerType && subscription.auto_renew && (
              <Text style={styles.autoRenewDesc}>{getAutoRenewDescription()}</Text>
            )}

            {planState !== 'ended' && !subscription.auto_renew && (
              <Text style={styles.autoRenewDesc}>{getAutoRenewDescription()}</Text>
            )}

            {planState !== 'ended' && subscription.auto_renew && (
              <TouchableOpacity
                style={styles.renewFromRow}
                onPress={() => setRenewFromSheet(true)}
              >
                <Text style={styles.renewFromLabel}>Renews from</Text>
                <View style={styles.renewFromRight}>
                  <Text style={styles.renewFromValue}>
                    {subscription.renew_from === 'card' && savedCard
                      ? `${savedCard.card_brand} .... ${savedCard.card_last4}`
                      : `Wallet · ${formatNaira(walletBalance)}`}
                  </Text>
                  <ChevronRight size={16} color={GRAY} />
                </View>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Your benefits */}
        {subscription && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Your benefits</Text>
            <View style={styles.card}>
              {getBenefitRows(subscription.plan_name, benefitUsage).map((b, i) => (
                <View
                  key={i}
                  style={[
                    styles.benefitRow,
                    i < getBenefitRows(subscription.plan_name, benefitUsage).length - 1 &&
                      styles.benefitRowBorder,
                  ]}
                >
                  <View style={styles.benefitLeft}>
                    <Text style={styles.benefitName}>{b.name}</Text>
                    <Text style={styles.benefitMeta}>{b.meta}</Text>
                  </View>
                  <TouchableOpacity
                        onPress={() => {
                            if (planState === 'ended') return;
                            if (b.action === 'View') {
                                navigation.navigate('Subscriptions', { initialTab: 'my_promotions' });
                                } else {
                                navigation.navigate('MyCredits');
                                }
                        }}
                        >
                    <Text style={[
                      styles.benefitAction,
                      planState === 'ended' && styles.benefitActionExpired,
                    ]}>
                      {planState === 'ended' ? 'Expired' : b.action}
                    </Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Last payment */}
        {payments.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Last payment</Text>
            <View style={styles.card}>
              <TouchableOpacity
                style={styles.paymentRow}
                onPress={() => setReceiptSheet(payments[0])}
              >
                <Text style={styles.paymentRowText}>
                  {formatNaira(payments[0].amount_paid)} ·{' '}
                  {formatDateShort(payments[0].created_at)} ·{' '}
                  {payments[0].flw_reference}
                </Text>
                <ChevronRight size={16} color={GRAY} />
              </TouchableOpacity>
              {payments.length > 1 && (
                <TouchableOpacity
                  style={styles.seeAllRow}
                  onPress={() => navigation.navigate('PaymentHistory', {
                    payments,
                  })}
                >
                  <Text style={styles.seeAllText}>See all</Text>
                </TouchableOpacity>
              )}
            </View>
            {subscription?.auto_renew ? (
              <Text style={styles.footnote}>
                This plan renews automatically every 30 days. We'll remind you 7 days before each charge
              </Text>
            ) : (
              <Text style={styles.footnote}>
                This plan won't renew. We'll remind you 7, 3 and 0 days before it ends.
              </Text>
            )}
          </View>
        )}

        {/* CTA */}
        <View style={styles.ctaRow}>
          {planState === 'ended' ? (
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => navigation.navigate('Subscriptions')}
            >
              <Text style={styles.primaryBtnText}>
                Renew {planName}
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => navigation.navigate('Subscriptions')}
            >
              <Text style={styles.upgradeLinkText}>Upgrade Plan</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Turn off auto-renew sheet */}
      <Modal visible={autoRenewSheet} transparent animationType="slide">
        <View style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            <TouchableOpacity
              style={styles.sheetClose}
              onPress={() => setAutoRenewSheet(false)}
            >
              <X size={24} color="#111827" />
            </TouchableOpacity>
            <Text style={styles.sheetTitle}>Turn off auto renew?</Text>
            <Text style={styles.sheetText}>
              {planName} will end on {subscription ? formatDateShort(subscription.ends_at) : ''}. You keep your Verified badge, credits and boosts until then, and nothing will be charged. You can turn it back on any time before then.
            </Text>
            <TouchableOpacity
              style={styles.sheetPrimaryBtn}
              onPress={confirmTurnOffAutoRenew}
            >
              <Text style={styles.sheetPrimaryBtnText}>Turn off auto-renew</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.sheetLinkBtn}
              onPress={() => setAutoRenewSheet(false)}
            >
              <Text style={styles.sheetLinkBtnText}>Keep auto-renew on</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Renew from sheet */}
      <Modal visible={renewFromSheet} transparent animationType="slide">
        <View style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Renew from</Text>
              <TouchableOpacity onPress={() => setRenewFromSheet(false)}>
                <X size={24} color="#111827" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.renewOption}
              onPress={() => handleRenewFromChange('wallet')}
            >
              <View style={[
                styles.radio,
                subscription?.renew_from === 'wallet' && styles.radioSelected,
              ]}>
                {subscription?.renew_from === 'wallet' && (
                  <View style={styles.radioDot} />
                )}
              </View>
              <Text style={styles.renewOptionText}>Wallet</Text>
              <Text style={styles.renewOptionBalance}>
                {formatNaira(walletBalance)}
              </Text>
            </TouchableOpacity>

            {savedCard && (
              <TouchableOpacity
                style={styles.renewOption}
                onPress={() => handleRenewFromChange('card')}
              >
                <View style={[
                  styles.radio,
                  subscription?.renew_from === 'card' && styles.radioSelected,
                ]}>
                  {subscription?.renew_from === 'card' && (
                    <View style={styles.radioDot} />
                  )}
                </View>
                <Text style={styles.renewOptionText}>
                  {savedCard.card_brand} .... {savedCard.card_last4}
                </Text>
                <TouchableOpacity onPress={handleRemoveCard}>
                  <Text style={styles.removeCardText}>Remove card</Text>
                </TouchableOpacity>
              </TouchableOpacity>
            )}

            <Text style={styles.renewFromHint}>
              If the first one can't be charged, we'll try the other
            </Text>

            <TouchableOpacity
              style={styles.sheetLinkBtn}
              onPress={() => {
                setRenewFromSheet(false);
                navigation.navigate('PaymentGateway', {
                  reviewData: {
                    paymentType:      'renewal',
                    planName:         subscription?.plan_name,
                    planPrice:        PLANS[subscription?.plan_name as PlanKey]?.price ?? 0,
                    creditApplied:    0,
                    totalToday:       PLANS[subscription?.plan_name as PlanKey]?.price ?? 0,
                    nextChargeDate:   subscription?.ends_at,
                    nextChargeAmount: PLANS[subscription?.plan_name as PlanKey]?.price ?? 0,
                    startsAt:         subscription?.ends_at,
                    endsAt:           subscription?.ends_at,
                    currentPlanEndsAt: subscription?.ends_at,
                  },
                  autoRenew:  true,
                  userEmail:  '',
                });
              }}
            >
              <Text style={styles.sheetLinkBtnText}>Add a card</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Receipt sheet */}
      <Modal visible={!!receiptSheet} transparent animationType="slide">
        <View style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Receipt</Text>
              <TouchableOpacity onPress={() => setReceiptSheet(null)}>
                <X size={24} color="#111827" />
              </TouchableOpacity>
            </View>
            {receiptSheet && (
              <>
                <Text style={styles.receiptStatus}>Paid</Text>
                <Text style={styles.receiptAmount}>
                  {formatNaira(receiptSheet.amount_paid)}
                </Text>
                <Text style={styles.receiptType}>
                  {getPaymentLabel(receiptSheet)}
                </Text>

                <View style={styles.receiptRows}>
                  <ReceiptRow
                    label={`${PLANS[receiptSheet.plan_name as PlanKey]?.name ?? receiptSheet.plan_name}, 30 days`}
                    value={formatNaira(receiptSheet.gross_amount)}
                  />
                  {receiptSheet.credit_applied > 0 && (
                    <ReceiptRow
                      label={`Credit applied`}
                      value={`- ${formatNaira(receiptSheet.credit_applied)}`}
                      green
                    />
                  )}
                  <View style={styles.receiptDivider} />
                  <ReceiptRow
                    label="Total paid"
                    value={formatNaira(receiptSheet.amount_paid)}
                    bold
                  />
                  <ReceiptRow
                    label="Valid"
                    value={`${formatDateShort(receiptSheet.valid_from)} to ${formatDate(receiptSheet.valid_to)}`}
                    gray
                  />
                  <ReceiptRow
                    label="Paid"
                    value={new Date(receiptSheet.created_at).toLocaleString('en-NG', {
                      day: 'numeric', month: 'short', year: 'numeric',
                      hour: 'numeric', minute: '2-digit',
                    })}
                    gray
                  />
                  <ReceiptRow
                    label="Payment method"
                    value={getPaymentMethod(receiptSheet)}
                    gray
                  />
                  <ReceiptRow
                    label="Reference"
                    value={receiptSheet.flw_reference ?? ''}
                    gray
                  />
                </View>

                <TouchableOpacity
                    style={styles.sheetPrimaryBtn}
                    onPress={() => handleShareReceipt(receiptSheet)}
                    >
                    <Text style={styles.sheetPrimaryBtnText}>Share receipt</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                    style={styles.sheetLinkBtn}
                    onPress={() => handleCopyReference(receiptSheet.flw_reference)}
                    >
                    <Text style={styles.sheetLinkBtnText}>Copy reference</Text>
                    </TouchableOpacity>
                <TouchableOpacity
                  style={styles.sheetLinkBtn}
                  onPress={() => {
                    setReceiptSheet(null);
                    navigation.navigate('HelpSupport');
                  }}
                >
                  <Text style={[styles.sheetLinkBtnText, { color: '#1D4ED8' }]}>
                    Need help with this payment?
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

// ── Benefit rows per plan ─────────────────────────────────────────────────────

interface BenefitRow {
  name:   string;
  meta:   string;
  action: string;
}

function getBenefitRows(planKey: PlanKey, usage: BenefitUsage | null): BenefitRow[] {
  const rows: BenefitRow[] = [];

  if (['grower', 'agri_pro', 'market_leader'].includes(planKey)) {
    const total = planKey === 'market_leader' ? 3 : 1;
    const left  = total - (usage?.carouselUsed ?? 0);
    rows.push({
      name:   'Carousel slot',
      meta:   `${left} of ${total} left`,
      action: 'Use',
    });
  }

  const trendingLeft = (usage?.trendingTotal ?? 1) - (usage?.trendingUsed ?? 0);
  rows.push({
    name:   'Trending spot',
    meta:   usage?.trendingRunning
      ? `0 of 1 left · ${usage.trendingRunning} running`
      : `${trendingLeft} of ${usage?.trendingTotal ?? 1} left`,
    action: usage?.trendingRunning ? 'View' : 'Use',
  });

  const searchLeft = (usage?.searchAdTotal ?? 0) - (usage?.searchAdUsed ?? 0);
  rows.push({
    name:   'Search Ads',
    meta:   `${searchLeft} of ${usage?.searchAdTotal ?? 0} left`,
    action: 'Use',
  });

  return rows;
}
// ── Receipt row component ─────────────────────────────────────────────────────

interface ReceiptRowProps {
  label: string;
  value: string;
  gray?:  boolean;
  green?: boolean;
  bold?:  boolean;
}

const ReceiptRow = ({ label, value, gray, green, bold }: ReceiptRowProps) => (
  <View style={receiptRowStyles.row}>
    <Text style={receiptRowStyles.label}>{label}</Text>
    <Text style={[
      receiptRowStyles.value,
      gray  && receiptRowStyles.gray,
      green && receiptRowStyles.green,
      bold  && receiptRowStyles.bold,
    ]}>
      {value}
    </Text>
  </View>
);

const receiptRowStyles = StyleSheet.create({
  row:   { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  label: { fontSize: 14, color: '#111827' },
  value: { fontSize: 14, color: '#111827', textAlign: 'right', flex: 1, marginLeft: 16 },
  gray:  { color: '#6B7280' },
  green: { color: GREEN },
  bold:  { fontWeight: '700' },
});

const styles = StyleSheet.create({
  safe:                 { flex: 1, backgroundColor: '#FFFFFF' },
  header:               { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  headerTitle:          { fontSize: 18, fontWeight: '700', color: '#111827' },
  scroll:               { padding: 20 },

  // Plan card
  planCard:             { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 16, marginBottom: 12 },
  planCardTop:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  planCardName:         { fontSize: 20, fontWeight: '700', color: '#111827' },
  planCardDates:        { fontSize: 13, color: GRAY, marginBottom: 10 },
  activeBadge:          { backgroundColor: '#DCFCE7', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6 },
  activeBadgeText:      { fontSize: 12, fontWeight: '700', color: '#166534' },
  endedBadge:           { backgroundColor: '#FEE2E2', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6 },
  endedBadgeText:       { fontSize: 12, fontWeight: '700', color: '#DC2626' },
  progressTrack:        { height: 6, backgroundColor: '#F3F4F6', borderRadius: 3, marginBottom: 6, overflow: 'hidden' },
  progressFill:         { height: 6, backgroundColor: GREEN, borderRadius: 3 },
  progressFillEnded:    { backgroundColor: '#E5E7EB' },
  progressLabel:        { fontSize: 13, color: GRAY, textAlign: 'right' },

  // Cards
  card:                 { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 16, marginBottom: 12 },
  section:              { marginBottom: 4 },
  sectionTitle:         { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 8 },

  // Auto-renew
  autoRenewRow:         { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  autoRenewLabel:       { flex: 1, fontSize: 15, fontWeight: '700', color: '#111827' },
  autoRenewOffLabel:    { flex: 1, fontSize: 13, color: GRAY },
  autoRenewState:       { fontSize: 14, marginRight: 8 },
  autoRenewDesc:        { fontSize: 13, color: GRAY, lineHeight: 19 },

  // Banners
  banner:               { borderRadius: 8, padding: 12, marginBottom: 8 },
  bannerWarning:        { backgroundColor: '#FFF7ED' },
  bannerError:          { backgroundColor: '#FEF2F2' },
  bannerText:           { fontSize: 13, lineHeight: 19, marginBottom: 6 },
  bannerTextWarning:    { color: '#92400E' },
  bannerTextError:      { color: '#991B1B' },
  bannerAction:         { fontSize: 13, fontWeight: '700', color: GREEN },

  // Renew from row
  renewFromRow:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#F3F4F6', paddingTop: 12, marginTop: 8 },
  renewFromLabel:       { fontSize: 13, color: GRAY },
  renewFromRight:       { flexDirection: 'row', alignItems: 'center', gap: 4 },
  renewFromValue:       { fontSize: 13, color: '#111827' },

  // Benefits
  benefitRow:           { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
  benefitRowBorder:     { borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  benefitLeft:          { flex: 1 },
  benefitName:          { fontSize: 14, fontWeight: '600', color: '#111827', marginBottom: 2 },
  benefitMeta:          { fontSize: 12, color: GRAY },
  benefitAction:        { fontSize: 14, fontWeight: '700', color: GREEN },
  benefitActionExpired: { color: GRAY },

  // Payments
  paymentRow:           { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  paymentRowText:       { fontSize: 14, color: '#111827', flex: 1 },
  seeAllRow:            { borderTopWidth: 1, borderTopColor: '#F3F4F6', paddingTop: 12, marginTop: 8, alignItems: 'center' },
  seeAllText:           { fontSize: 14, fontWeight: '700', color: GREEN },
  footnote:             { fontSize: 12, color: GRAY, lineHeight: 17, marginTop: 8 },

  // CTA
  ctaRow:               { alignItems: 'center', marginTop: 8 },
  primaryBtn:           { height: 56, backgroundColor: GREEN, borderRadius: 28, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40 },
  primaryBtnText:       { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  upgradeLinkText:      { fontSize: 15, fontWeight: '700', color: GREEN },

  // Sheets
  sheetOverlay:         { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet:                { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 44 },
  sheetHeader:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  sheetClose:           { alignSelf: 'flex-end', marginBottom: 12 },
  sheetTitle:           { fontSize: 20, fontWeight: '700', color: '#111827', marginBottom: 12 },
  sheetText:            { fontSize: 14, color: GRAY, lineHeight: 21, marginBottom: 24, textAlign: 'center' },
  sheetPrimaryBtn:      { height: 56, backgroundColor: GREEN, borderRadius: 28, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  sheetPrimaryBtnText:  { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  sheetLinkBtn:         { height: 48, justifyContent: 'center', alignItems: 'center' },
  sheetLinkBtnText:     { fontSize: 15, fontWeight: '700', color: GREEN },

  // Renew from options
  renewOption:          { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  renewOptionText:      { flex: 1, fontSize: 14, color: '#111827' },
  renewOptionBalance:   { fontSize: 14, color: GRAY },
  removeCardText:       { fontSize: 13, fontWeight: '600', color: '#1D4ED8' },
  renewFromHint:        { fontSize: 12, color: GRAY, textAlign: 'center', marginVertical: 12 },
  radio:                { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: '#9CA3AF', justifyContent: 'center', alignItems: 'center' },
  radioSelected:        { borderColor: GREEN },
  radioDot:             { width: 12, height: 12, borderRadius: 6, backgroundColor: GREEN },

  // Receipt
  receiptStatus:        { fontSize: 13, fontWeight: '700', color: GREEN, textAlign: 'center', marginBottom: 4 },
  receiptAmount:        { fontSize: 32, fontWeight: '700', color: '#111827', textAlign: 'center', marginBottom: 4 },
  receiptType:          { fontSize: 14, color: GRAY, textAlign: 'center', marginBottom: 20 },
  receiptRows:          { borderWidth: 1, borderColor: '#F3F4F6', borderRadius: 10, padding: 14, marginBottom: 20 },
  receiptDivider:       { height: 1, backgroundColor: '#F3F4F6', marginVertical: 6 },
});