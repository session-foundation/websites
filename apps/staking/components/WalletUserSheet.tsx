'use client';

import { walletSheetVestingTab } from '@/components/Vesting/WalletSheetVestingTab';
import { useNetworkTakesNewToken } from '@/hooks/useNetworkTakesNewToken';
import { customSettings } from '@/lib/constants';
import { useVesting } from '@/providers/vesting-provider';
import { SpecialDataTestId } from '@/testing/data-test-ids';
import {
  formatTokenBigInt,
  useStakingTokens,
  useTokenBalance,
} from '@session/contracts/hooks/StakingTokens';
import { useStakingChainId } from '@session/contracts/hooks/useStakingChainId';
import WalletUserSheetUI from '@session/wallet/components/WalletUserSheet';
import { useWallet } from '@session/wallet/hooks/useWallet';
import { useSetWalletSheetPrimaryToken } from '@session/wallet/providers/web3wallet-provider';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

/**
 * Once the network takes the new token, the sheet's balance is that token, as in the header. Returns
 * the wallet's SESH balance to show beside it then, if it holds any and is on the staking chain.
 */
function useNewTokenSheetBalance() {
  const { sesh, newToken } = useStakingTokens();
  const { networkTakesNewToken } = useNetworkTakesNewToken();
  const showNewToken = !!newToken && networkTakesNewToken === true;
  const setPrimaryToken = useSetWalletSheetPrimaryToken();
  const newTokenAddress = showNewToken ? newToken.address : undefined;
  const newTokenSymbol = newToken?.symbol;

  useEffect(() => {
    if (!newTokenAddress || !newTokenSymbol) return;
    setPrimaryToken({
      address: newTokenAddress,
      name: newTokenSymbol,
      symbol: newTokenSymbol,
      // Absolute: the wallet app fetches it itself when the token is added to it.
      iconSrc: `${window.location.origin}/images/fold_logo.svg`,
    });
    return () => setPrimaryToken(null);
  }, [newTokenAddress, newTokenSymbol, setPrimaryToken]);

  // The sheet shows the new token only on the staking chain; elsewhere its balance is another row.
  const { chainId } = useWallet();
  const stakingChainId = useStakingChainId();
  const onStakingChain = chainId === stakingChainId;
  const { balance: seshBalance } = useTokenBalance(showNewToken ? sesh?.address : undefined);
  return showNewToken && onStakingChain && sesh && seshBalance
    ? formatTokenBigInt(seshBalance, sesh)
    : null;
}

function AlsoHeldLine({ amount }: { amount: string }) {
  const dict = useTranslations('wallet.sheet');
  return (
    <div
      // Below md the sheet ends at the screen's bottom, where the status bar sits over it.
      className="mb-10 flex justify-between gap-2 border-session-text/20 border-t pt-3 text-base md:mb-0"
      data-testid={SpecialDataTestId.Wallet_Sheet_Also_Held}
    >
      <span className="text-session-text/70">{dict('alsoHeld')}</span>
      <span className="font-medium">{amount}</span>
    </div>
  );
}

export function WalletUserSheet() {
  const { contracts } = useVesting();
  const seshAlsoHeld = useNewTokenSheetBalance();
  return (
    <WalletUserSheetUI
      customTabs={[walletSheetVestingTab]}
      customSettings={customSettings}
      mainTabConfig={{
        customButtons: contracts.length ? [{ id: 'vesting', label: 'Vesting Contracts' }] : [],
        connectedChildren: seshAlsoHeld ? <AlsoHeldLine amount={seshAlsoHeld} /> : null,
      }}
    />
  );
}
