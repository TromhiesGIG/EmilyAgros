// src/screens/admin/AdminWaitlistScreen.tsx
import React, { useCallback, useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  ActivityIndicator, RefreshControl, Linking, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { MessageCircle, Phone, X, Mail } from 'lucide-react-native';
import { supabase } from '../../services/supabase';

const OFFER_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

const GREEN = '#008102';
const GRAY  = '#6B7280';

const BUNDLE_LABELS: Record<string, string> = {
  grower:        'Grower',
  agri_pro:      'Agri-Pro',
  market_leader: 'Market Leader',
  carousel:      'Carousel',
};

// Matches the exact choices sellers pick from on the "Join waitlist" sheet
// (WhatsApp / Phone / Email) — this used to only recognize whatsapp/sms/call,
// so an 'email' or 'phone' preference silently fell through to "Call".
const PREFERRED_CONTACT_LABELS: Record<string, string> = {
  whatsapp: 'WhatsApp',
  phone:    'Call',
  email:    'Email',
};

export const AdminWaitlistScreen = () => {
  const [items, setItems]           = useState<any[]>([]);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab]   = useState<'bundle' | 'boost'>('bundle');

  useFocusEffect(useCallback(() => { fetchWaitlist(); }, []));

  // Tick every 30s so active countdowns stay accurate while the screen is open.
  const [, forceTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => forceTick(n => n + 1), 30000);
    return () => clearInterval(t);
  }, []);

  // Realtime: any change to the waitlist or the slots pool refreshes this
  // screen automatically, so admin never has to pull-to-refresh to see a
  // new join, a cancellation, or a slot freeing up.
  useEffect(() => {
    const channel = supabase
      .channel('admin-waitlist-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'promotion_waitlist' }, () => {
        fetchWaitlist();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'carousel_slots' }, () => {
        fetchWaitlist();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  const fetchWaitlist = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    try {
      const nowIso = new Date().toISOString();

      // Client-side sweep: release any slot that was held past its 24h deadline
      // without being claimed, then delete the matching expired waitlist offer.
      // No cron / Edge Function needed — this runs whenever the screen loads.
      await supabase
        .from('carousel_slots')
        .update({
          is_available: true,
          slot_type:    'empty',
          seller_id:    null,
          promotion_id: null,
          product_id:   null,
          expires_at:   null,
        })
        .eq('slot_type', 'held')
        .lt('expires_at', nowIso);

      await supabase
        .from('promotion_waitlist')
        .delete()
        .eq('status', 'offered')
        .lt('offer_expires_at', nowIso);

      const { data: waitlistData, error } = await supabase
        .from('promotion_waitlist')
        .select('*')
        .in('status', ['waiting', 'offered'])
        .order('created_at', { ascending: true });

      if (error) throw error;
      if (!waitlistData || waitlistData.length === 0) {
        setItems([]);
        return;
      }

      const sellerIds = waitlistData.map((w: any) => w.seller_id);
      const { data: sellers } = await supabase
        .from('profiles')
        .select('id, full_name, phone_number')
        .in('id', sellerIds);

      const sellerMap: Record<string, any> = {};
      (sellers ?? []).forEach((s: any) => { sellerMap[s.id] = s; });

      setItems(waitlistData.map((w: any) => ({
        ...w,
        seller: sellerMap[w.seller_id] ?? null,
      })));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Pressing a contact button both opens the messaging app AND starts the
  // 24h claim window for that one seller — and physically reserves one slot
  // for them (held, unavailable to the general pool) so nobody else can take
  // it while they decide. Works the same way for bundle plans and standalone
  // boosts now that both have a "Claim now" button on the seller's side.
  const startOffer = async (item: any): Promise<boolean> => {
    const holdExpiresAt = new Date(Date.now() + OFFER_WINDOW_MS).toISOString();
    const slotPurpose    = item.bundle_name !== 'carousel' ? 'bundle' : 'standalone';

    if (item.status === 'offered') {
      // Already holding a slot for them — just refresh the countdown.
      await supabase
        .from('carousel_slots')
        .update({ expires_at: holdExpiresAt })
        .eq('seller_id', item.seller_id)
        .eq('slot_type', 'held')
        .eq('slot_purpose', slotPurpose);
    } else {
      // Reserve one open slot of the right kind for this seller specifically.
      const { data: openSlots } = await supabase
        .from('carousel_slots')
        .select('id')
        .eq('is_available', true)
        .eq('slot_purpose', slotPurpose)
        .eq('slot_type', 'empty')
        .order('slot_number', { ascending: true })
        .limit(1);

      if (!openSlots || openSlots.length === 0) {
        Alert.alert('No slot to hold', `There is no open ${slotPurpose === 'bundle' ? 'bundle' : 'boost'} slot right now to reserve for this seller.`);
        return false;
      }

      await supabase
        .from('carousel_slots')
        .update({
          is_available: false,
          slot_type:    'held',
          seller_id:    item.seller_id,
          expires_at:   holdExpiresAt,
        })
        .eq('id', openSlots[0].id);
    }

    await supabase
      .from('promotion_waitlist')
      .update({
        status:           'offered',
        offer_expires_at: holdExpiresAt,
      })
      .eq('id', item.id);

    await fetchWaitlist();
    return true;
  };

  // Removes someone from the waitlist directly. If they had an active offer
  // (meaning a slot is physically held for them), the held slot is released
  // back to the open pool first so it doesn't sit stuck.
  const cancelWaitlistEntry = async (item: any) => {
    const slotPurpose = item.bundle_name !== 'carousel' ? 'bundle' : 'standalone';

    if (item.status === 'offered') {
      await supabase
        .from('carousel_slots')
        .update({
          is_available: true,
          slot_type:    'empty',
          seller_id:    null,
          promotion_id: null,
          product_id:   null,
          expires_at:   null,
        })
        .eq('seller_id', item.seller_id)
        .eq('slot_type', 'held')
        .eq('slot_purpose', slotPurpose);
    }

    const { error } = await supabase
      .from('promotion_waitlist')
      .delete()
      .eq('id', item.id);

    if (error) {
      console.error(error);
      Alert.alert('Could not cancel', 'Something went wrong removing this seller from the waitlist.');
      return;
    }

    await fetchWaitlist();
  };

  const confirmCancel = (item: any) => {
    const name = item.seller?.full_name ?? 'this seller';
    Alert.alert(
      'Remove from waitlist',
      `Remove ${name} from the waitlist? ${item.status === 'offered' ? 'Their held slot will be released back to the pool.' : ''}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => cancelWaitlistEntry(item) },
      ]
    );
  };

  const getContactPhone = (item: any) =>
    item.contact_phone || item.seller?.phone_number || '';

  const contactWhatsApp = async (item: any) => {
    const ok = await startOffer(item);
    if (!ok) return;
    const phone     = getContactPhone(item);
    const formatted = phone.replace(/^0/, '234');
    const name      = item.seller?.full_name ?? 'there';
    const bundle    = BUNDLE_LABELS[item.bundle_name] ?? item.bundle_name ?? 'bundle';
    const msg       = encodeURIComponent(
      `Hi ${name}! Great news. A carousel slot just opened up on EmilyAgros. Your ${bundle} bundle is now available. Go to your profile on the app to get started or reply to this message and we will set it up for you right away.`
    );
    Linking.openURL(`https://wa.me/${formatted}?text=${msg}`);
  };

  const contactCall = async (item: any) => {
    const ok = await startOffer(item);
    if (!ok) return;
    Linking.openURL(`tel:${getContactPhone(item)}`);
  };

  const contactSMS = async (item: any) => {
    const ok = await startOffer(item);
    if (!ok) return;
    const phone  = getContactPhone(item);
    const name   = item.seller?.full_name ?? 'there';
    const bundle = BUNDLE_LABELS[item.bundle_name] ?? item.bundle_name ?? 'bundle';
    const msg    = encodeURIComponent(
      `Hi ${name}! A carousel slot just opened on EmilyAgros. Your ${bundle} bundle is now available. Reply to this message to get started.`
    );
    Linking.openURL(`sms:${phone}?body=${msg}`);
  };

  const contactEmail = async (item: any) => {
    const ok = await startOffer(item);
    if (!ok) return;
    const email = item.contact_email;
    if (!email) {
      Alert.alert('No email on file', 'This seller did not leave an email address.');
      return;
    }
    const name    = item.seller?.full_name ?? 'there';
    const bundle  = BUNDLE_LABELS[item.bundle_name] ?? item.bundle_name ?? 'bundle';
    const subject = encodeURIComponent('Your EmilyAgros carousel slot is ready');
    const body    = encodeURIComponent(
      `Hi ${name},\n\nGreat news. A carousel slot just opened up on EmilyAgros. Your ${bundle} bundle is now available. Go to your profile on the app to get started or reply to this email and we will set it up for you right away.`
    );
    Linking.openURL(`mailto:${email}?subject=${subject}&body=${body}`);
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-NG', {
      day: 'numeric', month: 'short', year: 'numeric',
    });

  const formatCountdown = (iso: string) => {
    const diff = new Date(iso).getTime() - Date.now();
    if (diff <= 0) return 'Expired';
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    return `${h}h ${m}m left`;
  };

  const bundleItems = items.filter((i: any) => i.bundle_name !== 'carousel');
  const boostItems  = items.filter((i: any) => i.bundle_name === 'carousel');
  const displayItems = activeTab === 'bundle' ? bundleItems : boostItems;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Waitlist</Text>
        <View style={styles.countBadge}>
          <Text style={styles.countText}>
            {items.filter((i: any) => i.status === 'waiting').length} waiting
            {items.some((i: any) => i.status === 'offered') &&
              ` · ${items.filter((i: any) => i.status === 'offered').length} offered`}
          </Text>
        </View>
      </View>

      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'bundle' && styles.tabBtnActive]}
          onPress={() => setActiveTab('bundle')}
        >
          <Text style={[styles.tabBtnText, activeTab === 'bundle' && styles.tabBtnTextActive]}>
            Bundles ({bundleItems.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'boost' && styles.tabBtnActive]}
          onPress={() => setActiveTab('boost')}
        >
          <Text style={[styles.tabBtnText, activeTab === 'boost' && styles.tabBtnTextActive]}>
            Boosts ({boostItems.length})
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={GREEN} style={{ marginTop: 60 }} />
      ) : displayItems.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No one waiting</Text>
          <Text style={styles.emptySub}>
            {activeTab === 'bundle'
              ? 'When bundle carousel slots fill up, waitlisted sellers appear here.'
              : 'When boost carousel slots fill up, waitlisted sellers appear here.'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={displayItems}
          keyExtractor={i => i.id}
          contentContainerStyle={{ padding: 16 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => fetchWaitlist(true)} tintColor={GREEN} />
          }
          renderItem={({ item, index }) => {
            const isOffered  = item.status === 'offered';
            // "Next up" = first waiting (non-offered) row in this tab's ordered list.
            const isNextUp   = !isOffered &&
              displayItems.findIndex((i: any) => i.status === 'waiting') === index;

            return (
              <View style={[styles.card, isOffered && styles.cardOffered]}>
                <View style={styles.cardTop}>
                  <View>
                    <View style={styles.nameRow}>
                      <Text style={styles.sellerName}>{item.seller?.full_name ?? 'Unknown'}</Text>
                      {isNextUp && (
                        <View style={styles.nextUpBadge}>
                          <Text style={styles.nextUpText}>Next up</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.sellerPhone}>{item.seller?.phone_number ?? 'No phone'}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={styles.bundleBadge}>
                      <Text style={styles.bundleText}>
                        {BUNDLE_LABELS[item.bundle_name] ?? item.bundle_name ?? 'Carousel'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.cancelIconBtn}
                      onPress={() => confirmCancel(item)}
                    >
                      <X size={14} color={GRAY} />
                    </TouchableOpacity>
                  </View>
                </View>

                <Text style={styles.waitingSince}>
                  Waiting since {formatDate(item.created_at)}
                </Text>

                {isOffered && (
                  <View style={styles.offerBanner}>
                    <Text style={styles.offerBannerText}>
                      Offer sent · {formatCountdown(item.offer_expires_at)}
                    </Text>
                  </View>
                )}

                {/* Contact info */}
                <View style={styles.contactInfo}>
                  <Text style={styles.contactInfoText}>
                    Prefers: {PREFERRED_CONTACT_LABELS[item.preferred_contact] ?? 'Not set'}
                  </Text>
                  <Text style={styles.contactInfoText}>
                    {item.preferred_contact === 'email'
                      ? `Email: ${item.contact_email || 'Not provided'}`
                      : `Number: ${item.contact_phone || item.seller?.phone_number || 'Not provided'}`}
                  </Text>
                </View>

                <View style={styles.actions}>
                  <TouchableOpacity
                    style={styles.waBtn}
                    onPress={() => contactWhatsApp(item)}
                  >
                    <MessageCircle size={16} color="#FFFFFF" />
                    <Text style={styles.waBtnText}>WhatsApp</Text>
                  </TouchableOpacity>

                  {item.preferred_contact === 'email' ? (
                    <TouchableOpacity
                      style={styles.smsBtn}
                      onPress={() => contactEmail(item)}
                    >
                      <Mail size={16} color="#1565C0" />
                      <Text style={styles.smsBtnText}>Email</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={styles.smsBtn}
                      onPress={() => contactSMS(item)}
                    >
                      <MessageCircle size={16} color="#1565C0" />
                      <Text style={styles.smsBtnText}>SMS</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={styles.callBtn}
                    onPress={() => contactCall(item)}
                  >
                    <Phone size={16} color={GREEN} />
                    <Text style={styles.callBtnText}>Call</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe:           { flex: 1, backgroundColor: '#FFFFFF' },
  header:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  headerTitle:    { fontSize: 18, fontWeight: '700', color: '#111827' },
  countBadge:     { backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  countText:      { fontSize: 12, fontWeight: '700', color: '#92400E' },
  tabRow:         { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  tabBtn:         { flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: '#F3F4F6', alignItems: 'center' },
  tabBtnActive:   { backgroundColor: '#F0FDF4' },
  tabBtnText:     { fontSize: 13, fontWeight: '600', color: GRAY },
  tabBtnTextActive: { color: GREEN },
  cancelIconBtn:  { width: 24, height: 24, borderRadius: 12, backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center' },
  empty:          { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40 },
  emptyTitle:     { fontSize: 20, fontWeight: '700', color: '#111827', marginBottom: 8 },
  emptySub:       { fontSize: 14, color: GRAY, textAlign: 'center' },
  card:           { backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB', padding: 14, marginBottom: 12 },
  cardOffered:    { borderColor: '#FDBA74', borderWidth: 1.5 },
  cardTop:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  nameRow:        { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sellerName:     { fontSize: 15, fontWeight: '700', color: '#111827' },
  sellerPhone:    { fontSize: 13, color: GRAY, marginTop: 2 },
  bundleBadge:    { backgroundColor: '#F0FDF4', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  bundleText:     { fontSize: 12, fontWeight: '700', color: GREEN },
  waitingSince:   { fontSize: 12, color: GRAY, marginBottom: 12 },
  nextUpBadge:     { backgroundColor: '#DCFCE7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20 },
  nextUpText:      { fontSize: 11, fontWeight: '700', color: GREEN },
  offerBanner:     { backgroundColor: '#FFF7ED', borderRadius: 8, padding: 8, marginBottom: 12 },
  offerBannerText: { fontSize: 12, fontWeight: '700', color: '#D97706' },
  actions:        { flexDirection: 'row', gap: 8 },
  contactInfo:     { backgroundColor: '#F9FAFB', borderRadius: 8, padding: 8, marginBottom: 12, gap: 3 },
  contactInfoText: { fontSize: 12, color: GRAY },
  waBtn:           { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, height: 38, borderRadius: 19, backgroundColor: '#075E54' },
  waBtnText:       { color: '#FFFFFF', fontWeight: '600', fontSize: 12 },
  smsBtn:          { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: '#1565C0' },
  smsBtnText:      { color: '#1565C0', fontWeight: '600', fontSize: 12 },
  callBtn:         { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: GREEN },
  callBtnText:     { color: GREEN, fontWeight: '600', fontSize: 12 },
});