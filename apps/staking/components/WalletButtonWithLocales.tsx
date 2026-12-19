'use client';

import { useNetworkTakesFold } from '@/hooks/useNetworkTakesFold';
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
  const { sesh, fold } = useStakingTokens();
  const { networkTakesFold } = useNetworkTakesFold();
  const showFold = !!fold && networkTakesFold === true;
  const { balance: foldBalance } = useTokenBalance(showFold ? fold.address : undefined);
  const { balance: seshBalance } = useTokenBalance(showFold ? sesh?.address : undefined);
  if (!showFold || foldBalance === undefined) return undefined;
  const parts = [formatTokenBigInt(foldBalance, fold)];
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
