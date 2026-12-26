/**
 * The phone's own network. The only file that touches the native packages, so tests replace it.
 */

import * as ExpoNetwork from 'expo-network';
import TcpSocket from 'react-native-tcp-socket';
import { Network, createNetwork } from './network';

async function ownAddress(): Promise<string | null> {
  const address = await ExpoNetwork.getIpAddressAsync().catch(() => null);
  return address && address !== '0.0.0.0' ? address : null;
}

export const phoneNetwork: Network | null = createNetwork(TcpSocket, ownAddress, [
  {},
  // Android sends traffic over mobile data when the Wi-Fi has no internet, unless told otherwise
  { interface: 'wifi' },
]);
