/**
 * Room numbers: phones on one Wi-Fi nearly always differ only in the last part of their address,
 * so that part is all people need to pass on. The whole address works too.
 */

const PART = '(25[0-5]|2[0-4]\\d|1?\\d?\\d)';
const ADDRESS = new RegExp(`^${PART}(\\.${PART}){3}$`);

/** 「23」 for 192.168.1.23 */
export const toRoomNumber = (address: string): string =>
  address.slice(address.lastIndexOf('.') + 1);

/**
 * The address meant by what was typed, or null when it cannot be one. A number alone needs the
 * address of this phone, which is null while it is not on a Wi-Fi.
 */
export function toAddress(typed: string, ownAddress: string | null): string | null {
  const text = typed.trim();
  const address = text.includes('.')
    ? text
    : ownAddress && `${ownAddress.slice(0, ownAddress.lastIndexOf('.'))}.${text}`;
  return address && ADDRESS.test(address) ? address : null;
}
