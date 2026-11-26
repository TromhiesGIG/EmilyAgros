// src/screens/main/PaymentHistoryScreen.tsx

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  SectionList,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import {
  formatNaira,
  formatDateShort,
  PLANS,
  type SubscriptionPayment,
  type PlanKey,
} from '../../services/subscriptionService';

const GREEN = '#008102';
const GRAY  = '#6B7280';

interface Props {
  navigation: any;
  route: {
    params: {
      payments: SubscriptionPayment[];
    };
  };
}

export const PaymentHistoryScreen = ({ navigation, route }: Props) => {
  const { payments } = route.params;

  const grouped = (() => {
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

  const getLabel = (p: SubscriptionPayment): string => {
    switch (p.payment_type) {
      case 'new_plan':          return `New plan: ${PLANS[p.plan_name as PlanKey]?.name ?? p.plan_name}`;
      case 'upgrade':           return `Upgrade to ${PLANS[p.plan_name as PlanKey]?.name ?? p.plan_name}`;
      case 'renewal':           return `${PLANS[p.plan_name as PlanKey]?.name ?? p.plan_name} renewal`;
      case 'automatic_renewal': return `${PLANS[p.plan_name as PlanKey]?.name ?? p.plan_name} renewal`;
      case 'switch_lower_plan': return `Switch to ${PLANS[p.plan_name as PlanKey]?.name ?? p.plan_name}`;
      default:                  return p.plan_name;
    }
  };

  const getMethod = (p: SubscriptionPayment): string => {
    if (p.payment_method === 'card' && p.card_last4) {
      return `${p.card_brand} .... ${p.card_last4}`;
    }
    if (p.payment_method === 'bank_transfer') return 'Bank transfer';
    return 'Wallet';
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <ArrowLeft size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Payment history</Text>
        <View style={{ width: 24 }} />
      </View>

      <SectionList
        sections={grouped}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderSectionHeader={({ section }) => (
          <Text style={styles.monthHeader}>{section.title}</Text>
        )}
        renderItem={({ item }) => (
          <View style={styles.paymentCard}>
            <View style={styles.paymentTop}>
              <Text style={styles.paymentLabel}>{getLabel(item)}</Text>
              <Text style={styles.paymentAmount}>
                {formatNaira(item.amount_paid)}
              </Text>
            </View>
            <Text style={styles.paymentMeta}>
              {formatDateShort(item.created_at)} · {getMethod(item)}
            </Text>
          </View>
        )}
        ListFooterComponent={
          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Boosts are in My promotions.
            </Text>
            <Text style={styles.footerText}>
              Wallet top-ups are in your Wallet.
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe:          { flex: 1, backgroundColor: '#F9FAFB' },
  header:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  headerTitle:   { fontSize: 18, fontWeight: '700', color: '#111827' },
  list:          { padding: 20, paddingBottom: 40 },
  monthHeader:   { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 10, marginTop: 8 },
  paymentCard:   { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 16, marginBottom: 8 },
  paymentTop:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  paymentLabel:  { fontSize: 14, fontWeight: '600', color: '#111827', flex: 1, marginRight: 8 },
  paymentAmount: { fontSize: 14, fontWeight: '700', color: '#111827' },
  paymentMeta:   { fontSize: 12, color: GRAY },
  footer:        { alignItems: 'center', marginTop: 24, gap: 4 },
  footerText:    { fontSize: 13, color: GRAY, textAlign: 'center' },
});