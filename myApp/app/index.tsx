import { Redirect, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import AsyncStorage from '@react-native-async-storage/async-storage';
import { View, ActivityIndicator } from 'react-native';

export default function Index() {
  const [isRegistered, setIsRegistered] = useState<boolean | null>(null);
  const router = useRouter();

  useEffect(() => {
    checkRegistration();
  }, []);

  const checkRegistration = async () => {
    try {
      const reg = await AsyncStorage.getItem('isRegistered');
      setIsRegistered(reg === 'true');
    } catch (e) {
      setIsRegistered(false);
    }
  };

  if (isRegistered === null) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (isRegistered) {
    return <Redirect href="/dashboard" />;
  }

  return <Redirect href="/gender-verification" />;
}

