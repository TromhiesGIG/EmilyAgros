import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { HomeStackParamList } from './types';
import { FAQsScreen }                  from '../screens/main/FAQsScreen';
import { AboutScreen }                 from '../screens/main/AboutScreen';
import { SignInMethodsScreen }         from '../screens/main/SignInMethodsScreen';
import { ProfileScreen }               from '../screens/main/ProfileScreen';
import { AccountSettingsScreen }       from '../screens/main/AccountSettingsScreen';
import { PersonalInfo }                from '../screens/main/PersonalInfo';
import { EmailAddressScreen }          from '../screens/main/EmailAddressScreen';
import { ChangePasswordScreen }        from '../screens/main/ChangePasswordScreen';
import { GeneralSettingsScreen }       from '../screens/main/GeneralSettingsScreen';
import { ManageNotifications }         from '../screens/main/ManageNotifications';
import { MyAdsScreen }                 from '../screens/main/MyAdsScreen';
import { AdDetailsScreen }             from '../screens/main/AdDetailsScreen';
import { MyWalletScreen }              from '../screens/main/MyWalletScreen';
import { WalletRechargeScreen }        from '../screens/main/WalletRechargeScreen';
import { FollowsScreen }               from '../screens/main/FollowsScreen';
import { SavedItemsScreen }            from '../screens/main/SavedItemsScreen';
import { SubscriptionsScreen }         from '../screens/main/SubscriptionsScreen';
import { MyPlanScreen }                from '../screens/main/MyPlanScreen';
import { ReviewAndPayScreen }          from '../screens/main/ReviewAndPayScreen';
import { PaymentGatewayScreen }        from '../screens/main/PaymentGatewayScreen';
import { PaymentResultScreen }         from '../screens/main/PaymentResultScreen';
import { PaymentHistoryScreen }        from '../screens/main/PaymentHistoryScreen';
import { MyCreditsScreen }             from '../screens/main/MyCreditsScreen';
import { UseCreditsScreen }            from '../screens/promotions/UseCreditsScreen';
import { LocationAccessScreen }        from '../screens/main/LocationAccessScreen';
import { TransactionHistoryScreen }    from '../screens/main/TransactionHistoryScreen';
import { DeleteAccountScreen }         from '../screens/main/DeleteAccountScreen';
import { ManageNotificationsScreen }   from '../screens/main/ManageNotificationsScreen';
import { PermissionsScreen }           from '../screens/main/PermissionsScreen';
import { AdSelectionScreen }           from '../screens/promotions/AdSelectionScreen';
import { PlanSelectionScreen }         from '../screens/promotions/PlanSelectionScreen';
import { PromotionPaymentScreen }      from '../screens/promotions/PromotionPaymentScreen';
import { PromotionConfirmationScreen } from '../screens/promotions/PromotionConfirmationScreen';
import { ApplyCreditScreen }           from '../screens/promotions/ApplyCreditScreen';
import { HelpSupportScreen }           from '../screens/main/HelpSupportScreen';
import { ChoosePlacementScreen } from '../screens/promotions/ChoosePlacementScreen';
import { BoostSummaryScreen }    from '../screens/promotions/BoostSummaryScreen';
import { PromotionDetailsScreen } from '../screens/promotions/PromotionDetailsScreen';
import { SellerProfileScreen } from '../screens/main/SellerProfileScreen';

const Stack = createStackNavigator<HomeStackParamList>();

export const ProfileStackNavigator = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Profile"             component={ProfileScreen} />
      <Stack.Screen name="AccountSettings"     component={AccountSettingsScreen} />
      <Stack.Screen name="PersonalInfo"        component={PersonalInfo} />
      <Stack.Screen name="EmailAddress"        component={EmailAddressScreen} />
      <Stack.Screen name="ChangePassword"      component={ChangePasswordScreen} />
      <Stack.Screen name="GeneralSettings"     component={GeneralSettingsScreen} />
      <Stack.Screen name="LocationAccess"      component={LocationAccessScreen} />
      <Stack.Screen name="Permissions"         component={PermissionsScreen} />
      <Stack.Screen name="ManageNotifications" component={ManageNotifications} />
      <Stack.Screen name="MyAds"               component={MyAdsScreen} />
      <Stack.Screen name="AdDetails"           component={AdDetailsScreen} />
      <Stack.Screen name="MyWallet"            component={MyWalletScreen} />
      <Stack.Screen name="WalletRecharge"      component={WalletRechargeScreen} />
      <Stack.Screen name="Follows"             component={FollowsScreen} />
      <Stack.Screen name="SavedItems"          component={SavedItemsScreen} />
      <Stack.Screen name="TransactionHistory"  component={TransactionHistoryScreen} />
      <Stack.Screen name="HelpSupport"         component={HelpSupportScreen} />
      <Stack.Screen name="FAQs"                component={FAQsScreen} />
      <Stack.Screen name="About"               component={AboutScreen} />
      <Stack.Screen name="SignInMethods"       component={SignInMethodsScreen} />
      <Stack.Screen name="DeleteAccount"       component={DeleteAccountScreen} />
      <Stack.Screen name="SellerProfile" component={SellerProfileScreen} />

      {/* Subscriptions and full payment flow */}
      <Stack.Screen name="Subscriptions"   component={SubscriptionsScreen} />
      <Stack.Screen name="MyPlan"          component={MyPlanScreen} />
      <Stack.Screen name="ReviewAndPay"    component={ReviewAndPayScreen} />
      <Stack.Screen name="PaymentGateway"  component={PaymentGatewayScreen} />
      <Stack.Screen name="PaymentResult"   component={PaymentResultScreen} />
      <Stack.Screen name="PaymentHistory"  component={PaymentHistoryScreen} />
      

      {/* Credits */}
      <Stack.Screen name="MyCredits"   component={MyCreditsScreen} />
      <Stack.Screen name="UseCredits"  component={UseCreditsScreen} />
      <Stack.Screen name="ApplyCredit" component={ApplyCreditScreen} />

      {/* Promotion flow */}
      <Stack.Screen name="ChoosePlacement"       component={ChoosePlacementScreen} />
      <Stack.Screen name="BoostSummary"          component={BoostSummaryScreen} />
      <Stack.Screen name="AdSelection"           component={AdSelectionScreen} />
      <Stack.Screen name="PlanSelection"         component={PlanSelectionScreen} />
      <Stack.Screen name="PromotionPayment"      component={PromotionPaymentScreen} />
      <Stack.Screen name="PromotionDetails" component={PromotionDetailsScreen} />
      <Stack.Screen name="PromotionConfirmation" component={PromotionConfirmationScreen} />
    </Stack.Navigator>
  );
};