// src/screens/main/PaymentGatewayScreen.tsx

import React, { useRef, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PayWithFlutterwave from 'flutterwave-react-native';
import { useAuth } from '../../providers/AuthProvider';
import {
  confirmCardPayment,
  generateReference,
  PlanKey,
  type ReviewAndPayData,
} from '../../services/subscriptionService';
import { supabase } from '../../services/supabase';

const GREEN = '#008102';
const GRAY  = '#6B7280';

const FLW_PUBLIC_KEY = process.env.EXPO_PUBLIC_FLW_PUBLIC_KEY ?? '';

interface RedirectParams {
  status: 'successful' | 'cancelled';
  transaction_id?: string;
  tx_ref: string;
}

export const PaymentGatewayScreen = ({ navigation, route }: any) => {
  const { user }                             = useAuth();
  const { reviewData, autoRenew, userEmail } = route.params as {
    reviewData: ReviewAndPayData;
    autoRenew:  boolean;
    userEmail:  string;
  };

  const [leaveDialog, setLeaveDialog] = useState(false);
  const [processing, setProcessing]   = useState(false);
  const [triggerPay, setTriggerPay]   = useState(false);
  const txRef                         = useRef(generateReference());
  const onPressRef                    = useRef<(() => void) | null>(null);

  const amount = reviewData.totalToday > 0 ? reviewData.totalToday : reviewData.planPrice;

  // Trigger Flutterwave after first render, not during render
  useEffect(() => {
    const timer = setTimeout(() => {
      setTriggerPay(true);
    }, 300);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (triggerPay && onPressRef.current) {
      onPressRef.current();
    }
  }, [triggerPay]);

  const handleRedirect = async (data: RedirectParams) => {
    if (!user) return;

    if (data.status === 'cancelled') {
      navigation.replace('PaymentResult', {
        result:      'cancelled',
        paymentType: reviewData.paymentType,
        planName:    reviewData.planName,
        reference:   txRef.current,
      });
      return;
    }

    if (!data.transaction_id) {
      navigation.replace('PaymentResult', {
        result:      'pending',
        paymentType: reviewData.paymentType,
        planName:    reviewData.planName,
        reference:   txRef.current,
      });
      return;
    }

        setProcessing(true);
    try {
      const boostData = route.params.boostData;

      if (boostData) {
        const days      = { '1_week': 7, '1_month': 30, '3_months': 90 }[boostData.planDuration as string] ?? 7;
        const now       = new Date();
        const expiresAt = new Date(now);
        expiresAt.setDate(expiresAt.getDate() + days);
        const needsReview = boostData.promotionType === 'carousel';

        const { data: promoData, error } = await supabase
          .from('promotions')
          .insert({
            seller_id:         user.id,
            product_id:        boostData.productId,
            promotion_type:    boostData.promotionType,
            plan_duration:     boostData.planDuration,
            status:            needsReview ? 'pending' : 'active',
            payment_method:    'flutterwave',
            amount_paid:       boostData.amount,
            flutterwave_tx_id: String(data.transaction_id),
            starts_at:         needsReview ? null : now.toISOString(),
            expires_at:        needsReview ? null : expiresAt.toISOString(),
          })
          .select()
          .single();

        if (error) throw error;

        if (needsReview && promoData) {
          await supabase.from('admin_queue').insert({
            promotion_id: promoData.id,
            seller_id:    user.id,
            product_id:   boostData.productId,
            status:       'pending',
          });
        }

        navigation.replace('PaymentResult', {
          result:      'success',
          paymentType: 'new_plan',
          planName:    boostData.promotionType,
          autoRenew:   false,
        });
      } else {
        const { subscription, payment } = await confirmCardPayment({
          userId:       user.id,
          targetPlan:   route.params.targetPlan as PlanKey,
          autoRenew,
          flwTxId:      String(data.transaction_id),
          flwReference: txRef.current,
          cardLast4:    '0000',
          cardBrand:    'Card',
        });
        navigation.replace('PaymentResult', {
          result:      'success',
          paymentType: reviewData.paymentType,
          planName:    reviewData.planName,
          payment,
          subscription,
          autoRenew,
        });
      }
    } catch {
      navigation.replace('PaymentResult', {
        result:      'failed',
        paymentType: route.params.boostData ? 'new_plan' : reviewData.paymentType,
        planName:    route.params.boostData ? route.params.boostData.promotionType : reviewData.planName,
        reference:   txRef.current,
      });
    }finally {
      setProcessing(false);
    }
  };

  if (processing) {
    return (
      <SafeAreaView style={styles.centerSafe}>
        <ActivityIndicator size="large" color={GREEN} />
        <Text style={styles.centerTitle}>Confirming your payment</Text>
        <Text style={styles.centerSubtext}>Please do not close the app</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <PayWithFlutterwave
        onRedirect={handleRedirect}
        options={{
          tx_ref:        txRef.current,
          authorization: FLW_PUBLIC_KEY,
          customer:      { email: userEmail },
          amount,
          currency:      'NGN',
        }}
        customButton={(props: any) => {
          // Store onPress in ref so useEffect can call it safely
          onPressRef.current = props.onPress;

          return (
            <View style={styles.gateway}>
              {props.isInitializing ? (
                <ActivityIndicator size="large" color={GREEN} />
              ) : null}
              <Text style={styles.gatewayTitle}>Opening secure payment...</Text>
              <Text style={styles.gatewaySubtext}>Please don't close the app</Text>
              {!props.isInitializing && (
                <TouchableOpacity
                  style={styles.triggerBtn}
                  onPress={props.onPress}
                >
                  <Text style={styles.triggerBtnText}>Tap to open payment</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        }}
      />

      <Modal visible={leaveDialog} transparent animationType="fade">
        <View style={styles.dialogOverlay}>
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>Leave Payment?</Text>
            <Text style={styles.dialogText}>
              If you've already paid, we'll confirm it for you and set up your plan
            </Text>
            <View style={styles.dialogBtns}>
              <TouchableOpacity
                style={styles.leaveBtn}
                onPress={() => {
                  setLeaveDialog(false);
                  navigation.goBack();
                }}
              >
                <Text style={styles.leaveBtnText}>Leave</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.stayBtn}
                onPress={() => setLeaveDialog(false)}
              >
                <Text style={styles.stayBtnText}>Stay</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe:           { flex: 1, backgroundColor: '#FFFFFF' },
  centerSafe:     { flex: 1, backgroundColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center', gap: 16 },
  centerTitle:    { fontSize: 18, fontWeight: '700', color: '#111827' },
  centerSubtext:  { fontSize: 14, color: GRAY },
  gateway:        { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16, padding: 32 },
  gatewayTitle:   { fontSize: 18, fontWeight: '600', color: '#111827', textAlign: 'center' },
  gatewaySubtext: { fontSize: 14, color: GRAY, textAlign: 'center' },
  triggerBtn:     { marginTop: 24, height: 56, backgroundColor: GREEN, borderRadius: 28, paddingHorizontal: 40, justifyContent: 'center', alignItems: 'center' },
  triggerBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  dialogOverlay:  { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center', padding: 32 },
  dialog:         { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 24, width: '100%' },
  dialogTitle:    { fontSize: 20, fontWeight: '700', color: '#111827', marginBottom: 10 },
  dialogText:     { fontSize: 14, color: GRAY, lineHeight: 20, marginBottom: 24 },
  dialogBtns:     { flexDirection: 'row', gap: 12 },
  leaveBtn:       { flex: 1, height: 52, backgroundColor: '#F0FDF4', borderRadius: 26, justifyContent: 'center', alignItems: 'center' },
  leaveBtnText:   { fontSize: 16, fontWeight: '700', color: GREEN },
  stayBtn:        { flex: 1, height: 52, backgroundColor: GREEN, borderRadius: 26, justifyContent: 'center', alignItems: 'center' },
  stayBtnText:    { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
});