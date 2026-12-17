'use client';

import { useNetworkTakesNewToken } from '@/hooks/useNetworkTakesNewToken';
import {
  formatTokenBigInt,
  useStakingTokens,
  useTokenBalance,
} from '@session/contracts/hooks/StakingTokens';
import { WalletButton, type WalletButtonProps } from '@session/wallet/components/WalletButton';
import { useTranslations } from 'next-intl';

/**
 * The wallet's balance once the network takes the new token: that token first, then SESH if the wallet
 * holds any. Undefined before then, and the button shows its own SESH balance.
 */
function useHeaderBalance() {
  const { sesh, newToken } = useStakingTokens();
  const { networkTakesNewToken } = useNetworkTakesNewToken();
  const showNewToken = !!newToken && networkTakesNewToken === true;
  const { balance: newTokenBalance } = useTokenBalance(showNewToken ? newToken.address : undefined);
  const { balance: seshBalance } = useTokenBalance(showNewToken ? sesh?.address : undefined);
  if (!showNewToken || newTokenBalance === undefined) return undefined;
  const parts = [formatTokenBigInt(newTokenBalance, newToken)];
  if (sesh && seshBalance) parts.push(formatTokenBigInt(seshBalance, sesh));
  return parts.join(' · ');
}

export default function WalletButtonWithLocales(props: Partial<WalletButtonProps>) {
  const dictWalletButton = useTranslations('wallet.modalButton');
  const balance = useHeaderBalance();

  return (
    <WalletButton
      disconnectedLabel={dictWalletButton('connect')}
      connectedAriaLabel={dictWalletButton('ariaConnected')}
      disconnectedAriaLabel={dictWalletButton('ariaDisconnected')}
      balanceOverride={balance}
      {...props}
    />
  );
}
