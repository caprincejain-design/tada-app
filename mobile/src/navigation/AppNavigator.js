import React from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createStackNavigator } from "@react-navigation/stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { ActivityIndicator, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { useAuth, isManager, isAdmin, isFinance } from "../context/AuthContext";

import LoginScreen from "../screens/LoginScreen";
import DashboardScreen from "../screens/DashboardScreen";
import ClaimsListScreen from "../screens/ClaimsListScreen";
import NewClaimScreen from "../screens/NewClaimScreen";
import ClaimDetailScreen from "../screens/ClaimDetailScreen";
import ScanBillScreen from "../screens/ScanBillScreen";
import AddBillScreen from "../screens/AddBillScreen";
import ApprovalScreen from "../screens/ApprovalScreen";
import PolicyScreen from "../screens/PolicyScreen";
import ReportsScreen from "../screens/ReportsScreen";
import ProfileScreen from "../screens/ProfileScreen";

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();

const GREEN = "#2e7d32";

function ClaimsStack() {
  return (
    <Stack.Navigator screenOptions={{ headerStyle: { backgroundColor: GREEN }, headerTintColor: "#fff" }}>
      <Stack.Screen name="ClaimsList" component={ClaimsListScreen} options={{ title: "My Claims" }} />
      <Stack.Screen name="NewClaim" component={NewClaimScreen} options={{ title: "New Claim" }} />
      <Stack.Screen name="ClaimDetail" component={ClaimDetailScreen} options={{ title: "Claim Details" }} />
      <Stack.Screen name="ScanBill" component={ScanBillScreen} options={{ title: "Scan Bill" }} />
      <Stack.Screen name="AddBill" component={AddBillScreen} options={{ title: "Add Bill" }} />
    </Stack.Navigator>
  );
}

function ApprovalStack() {
  return (
    <Stack.Navigator screenOptions={{ headerStyle: { backgroundColor: GREEN }, headerTintColor: "#fff" }}>
      <Stack.Screen name="ApprovalList" component={ApprovalScreen} options={{ title: "Pending Approvals" }} />
      <Stack.Screen name="ClaimDetail" component={ClaimDetailScreen} options={{ title: "Claim Details" }} />
    </Stack.Navigator>
  );
}

function PolicyStack() {
  return (
    <Stack.Navigator screenOptions={{ headerStyle: { backgroundColor: GREEN }, headerTintColor: "#fff" }}>
      <Stack.Screen name="PolicyList" component={PolicyScreen} options={{ title: "Policy Limits" }} />
    </Stack.Navigator>
  );
}

function ReportsStack() {
  return (
    <Stack.Navigator screenOptions={{ headerStyle: { backgroundColor: GREEN }, headerTintColor: "#fff" }}>
      <Stack.Screen name="ReportsDashboard" component={ReportsScreen} options={{ title: "Reports" }} />
    </Stack.Navigator>
  );
}

function MainTabs() {
  const { user } = useAuth();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: GREEN,
        tabBarInactiveTintColor: "#888",
        tabBarStyle: { paddingBottom: 4, height: 60 },
        tabBarLabelStyle: { fontSize: 11 },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          tabBarIcon: ({ color }) => <MaterialCommunityIcons name="view-dashboard" size={24} color={color} />,
        }}
      />
      <Tab.Screen
        name="Claims"
        component={ClaimsStack}
        options={{
          tabBarIcon: ({ color }) => <MaterialCommunityIcons name="file-document-multiple" size={24} color={color} />,
          title: "My Claims",
        }}
      />
      {(isManager(user) || isFinance(user)) && (
        <Tab.Screen
          name="Approvals"
          component={ApprovalStack}
          options={{
            tabBarIcon: ({ color }) => <MaterialCommunityIcons name="check-decagram" size={24} color={color} />,
            title: "Approvals",
          }}
        />
      )}
      {(isAdmin(user) || isManager(user)) && (
        <Tab.Screen
          name="Reports"
          component={ReportsStack}
          options={{
            tabBarIcon: ({ color }) => <MaterialCommunityIcons name="chart-bar" size={24} color={color} />,
          }}
        />
      )}
      {isAdmin(user) && (
        <Tab.Screen
          name="Policies"
          component={PolicyStack}
          options={{
            tabBarIcon: ({ color }) => <MaterialCommunityIcons name="shield-check" size={24} color={color} />,
          }}
        />
      )}
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarIcon: ({ color }) => <MaterialCommunityIcons name="account-circle" size={24} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={GREEN} />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {user ? (
          <Stack.Screen name="Main" component={MainTabs} />
        ) : (
          <Stack.Screen name="Login" component={LoginScreen} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
