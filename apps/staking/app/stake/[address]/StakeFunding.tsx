import { WalletInteractionButtonWithLocales } from '@/components/WalletInteractionButtonWithLocales';
import { NEXT_PUBLIC_RPC_URL_ARB, NEXT_PUBLIC_RPC_URL_ETH } from '@/lib/env';
import { usePrivy } from '@privy-io/react-auth';
import { Button } from '@session/ui/ui/button';
import { useWallet } from '@session/wallet/hooks/useWallet';
import {
  type Asset,
  type BuildActionCallsContext,
  SpiceFlowProvider,
  assetPositionId,
  relayerService,
  useSpiceAccount,
  useSpiceActionActivity,
  useSpiceSupply,
} from '@spicenet-io/spiceflow-ui';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type Address,
  createPublicClient,
  formatEther,
  formatUnits,
  http,
  isHash,
  zeroAddress,
} from 'viem';
import { arbitrum } from 'viem/chains';
import { WagmiContext, useAccount } from 'wagmi';
import {
  type StakeOrder,
  checkStake,
  confirmStake,
  matchesStake,
  originalDelivery,
  sesh,
  stakeCalls,
  stakeKey,
} from './stakeOrder';

const rpcOverrides = {
  1: NEXT_PUBLIC_RPC_URL_ETH || 'https://ethereum-rpc.publicnode.com',
  56: 'https://bsc-dataseed.bnbchain.org',
  137: 'https://polygon.drpc.org',
  143: 'https://rpc.monad.xyz',
  4114: 'https://rpc.mainnet.citrea.xyz',
  4663: 'https://rpc.mainnet.chain.robinhood.com',
  8453: 'https://mainnet.base.org',
  42161: NEXT_PUBLIC_RPC_URL_ARB || arbitrum.rpcUrls.default.http[0],
  99901: 'https://rpc.elysium.kinetiq.xyz',
};
const chains = Object.keys(rpcOverrides).map(Number);
const sources = chains.filter((id) => id !== arbitrum.id);
const reader = createPublicClient({ chain: arbitrum, transport: http(rpcOverrides[42161]) });
const liquidityVenues = {
  venues: [
    {
      protocol: 'uniswap-v4' as const,
      chainId: arbitrum.id,
      quoter: '0x8928074CA1b241D8Ec02815881c1Af11E8bC5219' as const,
      universalRouter: '0xa51afafe0263b40edaef0df8781ea9aa03e381a3' as const,
      permit2: '0x000000000022d473030f116ddee9f6b43ac78ba3' as const,
      hubCurrencies: [zeroAddress],
    },
  ],
};

type Props = { order: StakeOrder; onCancel: () => void; onCredit: () => Promise<void> };

const same = (a: string | undefined, b: string) => a?.toLowerCase() === b.toLowerCase();
const units = (amount: bigint, token: { symbol: string; decimals: number } = sesh) =>
  formatUnits(amount, token.decimals) + ' ' + token.symbol;

export default function StakeFunding(props: Props) {
  // Web3Sheet and the SDK can resolve different wagmi peers. Share the portal's
  // existing connector state without starting another wallet session.
  const { config } = useWallet();
  return (
    <WagmiContext.Provider value={config}>
      <SpiceFlowProvider
        network="mainnet"
        mode="7702"
        privy="spicenet"
        apiUrl="https://tx-submission-api.spicenet.io"
        supportedChainIds={chains}
        rpcOverrides={rpcOverrides}
        liquidityVenues={liquidityVenues}
      >
        <FundingAccount {...props} />
      </SpiceFlowProvider>
    </WagmiContext.Provider>
  );
}

function FundingAccount(props: Props) {
  const t = useTranslations('actionModules.staking.funding');
  const { ready, authenticated, user, login, logout } = usePrivy();
  const { externalAddress, embeddedAddress } = useSpiceAccount();
  const { owner } = props.order;
  const linked = user?.linkedAccounts.some(
    (account) =>
      account.type === 'wallet' &&
      account.chainType === 'ethereum' &&
      account.connectorType !== 'embedded' &&
      same(account.address, owner)
  );
  if (
    ready &&
    authenticated &&
    linked &&
    same(externalAddress, owner) &&
    embeddedAddress &&
    !same(embeddedAddress, owner) &&
    user?.linkedAccounts.some(
      (account) =>
        account.type === 'wallet' &&
        account.connectorType === 'embedded' &&
        same(account.address, embeddedAddress)
    )
  ) {
    return props.order.shortfall === 0n ? (
      <ResumeStake {...props} embedded={embeddedAddress} key={embeddedAddress} />
    ) : (
      <FundingReview {...props} embedded={embeddedAddress} key={embeddedAddress} />
    );
  }
  return (
    <>
      <p className="break-words text-sm">{t('consent', { owner })}</p>
      {ready && authenticated ? (
        <Button data-testid="button:funding-sign-out" onClick={() => void logout()}>
          {t('switch')}
        </Button>
      ) : ready && !authenticated ? (
        <Button data-testid="button:funding-sign-in" onClick={() => login()}>
          {t('login')}
        </Button>
      ) : (
        <p role="status">{t('checking')}</p>
      )}
      <Button data-testid="button:funding-back" variant="ghost" onClick={props.onCancel}>
        {t('back')}
      </Button>
    </>
  );
}

function ResumeStake(props: Props & { embedded: Address }) {
  const t = useTranslations('actionModules.staking.funding');
  const [delivery, setDelivery] = useState<bigint>();
  const { actions, loading, error, refresh } = useSpiceActionActivity(props.embedded, !delivery, {
    pendingOnly: true,
  });
  useEffect(() => {
    if (!delivery && !loading && !error)
      setDelivery(originalDelivery(props.order, props.embedded, actions));
  }, [actions, loading, error, delivery, props.order, props.embedded]);

  // External payment recovery requires the original positive output, even after delivery.
  if (delivery) return <FundingReview {...props} originalAmount={delivery} />;
  return (
    <>
      <p role="status">{error || (loading ? t('checking') : t('noPending'))}</p>
      {error && (
        <Button data-testid="button:funding-check-status" onClick={refresh}>
          {t('check')}
        </Button>
      )}
      <Button data-testid="button:funding-back" variant="ghost" onClick={props.onCancel}>
        {t('back')}
      </Button>
    </>
  );
}

function FundingReview({
  order,
  embedded,
  onCancel,
  onCredit,
  originalAmount,
}: Props & { embedded: Address; originalAmount?: bigint }) {
  const t = useTranslations('actionModules.staking.funding');
  const { connector } = useAccount();
  const { owner, shortfall, node, beneficiary } = order;
  const [source, setSource] = useState<Asset | null>(null);
  const [error, setError] = useState('');
  const [credited, setCredited] = useState(false);
  const [resuming, setResuming] = useState(false);
  const submitting = useRef(false);
  const key = stakeKey(order);
  const paymentAmount = formatUnits(originalAmount ?? shortfall, sesh.decimals);
  const buildActionCalls = useCallback(
    (amount: bigint, ctx: BuildActionCallsContext) => stakeCalls(order, amount, ctx),
    [order]
  );

  async function verifyWallet() {
    if (
      !connector ||
      !same((await connector.getAccounts())[0], owner) ||
      (await connector.getChainId()) !== arbitrum.id
    )
      throw new Error(t('walletChanged'));
  }

  const flow = useSpiceSupply({
    destinationToken: sesh,
    recipient: owner,
    sourceChains: sources,
    sourceWallet: 'external',
    balances: { external: true, embedded: false },
    selectedAsset: source && { asset: source, amount: paymentAmount },
    amountDirection: 'output',
    paymentAmount,
    maxSlippage: 0.01,
    actionExecution: { wallet: 'external', recoveryKey: key },
    buildActionCalls,
    async beforeSubmit(review) {
      if (
        originalAmount ||
        !source ||
        !ready ||
        !review.feeQuote ||
        review.operationKey !== flow.operationKey ||
        review.feeQuote !== flow.feeQuote ||
        review.feeQuote.destinationAmount !== shortfall ||
        !same(flow.assets.externalAddress, owner) ||
        !same(flow.assets.embeddedWalletAddress, embedded)
      )
        throw new Error(t('quoteChanged'));
      await Promise.all([verifyWallet(), checkStake(reader, order, false)]);
    },
    async onSuccess(hash) {
      if (!isHash(hash)) throw new Error(t('receipt'));
      await confirmStake(reader, order, hash);
      await onCredit();
      setCredited(true);
    },
  });
  const { assets, fees, status, quote } = flow;
  const { preview, sourceSpendCap, externalGasReserve: reserve } = fees;
  const choices = assets.selectable.filter(
    (asset) =>
      asset._source === 'wallet' &&
      asset.location === 'external' &&
      same(asset.owner, owner) &&
      sources.includes(asset.chainId) &&
      !asset.balanceError &&
      !asset.balanceStatus &&
      asset.balance > 0n
  );
  const selected =
    source && choices.find((asset) => assetPositionId(asset) === assetPositionId(source));
  const ready =
    !!selected &&
    fees.ready &&
    !!preview &&
    sourceSpendCap !== undefined &&
    sourceSpendCap > 0n &&
    sourceSpendCap <= selected.balance &&
    fees.destinationAmount === shortfall &&
    !flow.amount.isInsufficientBalance &&
    !fees.error &&
    !quote.quoteError &&
    !assets.error;
  const busy = resuming || status.isExecuting || status.finalizing;
  const retry = status.canRetry;
  const pending = status.pending || status.submissionStatus === 'unknown' || retry;
  const problem =
    error ||
    status.error ||
    status.recoveryError ||
    (!pending &&
      (fees.error ||
        quote.quoteError ||
        assets.error ||
        (source && !selected && !assets.loading && t('unavailable')) ||
        ((flow.amount.isInsufficientBalance ||
          (selected && sourceSpendCap !== undefined && sourceSpendCap > selected.balance)) &&
          t('insufficient'))));
  const review = !pending && !busy && !status.finalizationError && shortfall > 0n;
  const gasSource = reserve?.fundingSource;

  async function submit() {
    if (submitting.current || !flow.canExecute || (!retry && (originalAmount || !ready))) return;
    submitting.current = true;
    setError('');
    try {
      if (retry) {
        // A retry only continues the accepted wallet calls, never a new quote.
        setResuming(true);
        const action = status.activity.actions.find(
          (item) =>
            item.actionId === status.actionId &&
            same(item.user, embedded) &&
            item.externalExecution?.recoveryKey === key
        );
        if (
          !action ||
          !matchesStake(order, await relayerService.getExternalExecution(action.actionId))
        )
          throw new Error(t('mismatch'));
        await Promise.all([verifyWallet(), checkStake(reader, order, true)]);
        await flow.resumeExternalAction();
      } else await flow.submitPay();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('failed'));
    } finally {
      submitting.current = false;
      setResuming(false);
    }
  }

  if (credited)
    return <p role="status">{t('confirmed', { amount: units(order.amount), beneficiary })}</p>;
  return (
    <div className="flex min-w-0 flex-col gap-3 break-words text-sm">
      <p>
        {t('approval', { amount: units(order.amount), node: node.address, owner, beneficiary })}
      </p>
      {review && <p>{t('capacity')}</p>}
      {review ? (
        <>
          <label className="flex flex-col gap-1">
            {t('receive', { amount: units(shortfall) })}
            <select
              className="w-full rounded-lg border border-session-green bg-session-black p-3"
              value={selected ? assetPositionId(selected) : ''}
              onChange={(event) => {
                setError('');
                setSource(
                  choices.find((asset) => assetPositionId(asset) === event.target.value) ?? null
                );
              }}
            >
              <option value="">
                {assets.loading ? t('checking') : choices.length ? t('choose') : t('empty')}
              </option>
              {choices.map((asset) => (
                <option key={assetPositionId(asset)} value={assetPositionId(asset)}>
                  {units(asset.balance, asset)} · {asset.displayChainName ?? asset.chainId}
                </option>
              ))}
            </select>
          </label>
          {ready && preview && selected && sourceSpendCap !== undefined ? (
            <>
              <p>
                {t('cap', {
                  amount: units(sourceSpendCap, selected),
                  token: selected.address,
                  chain: selected.displayChainName ?? String(selected.chainId),
                })}
              </p>
              <p>
                {t('fees', {
                  platform: units(preview.spicenetFee, preview),
                  network: units(preview.gasFee + (preview.bridgeFee ?? 0n), preview),
                })}
              </p>
              {reserve && reserve.nativeAmount > 0n ? (
                <p>{t('gas', { amount: formatEther(reserve.nativeAmount) })}</p>
              ) : null}
              {gasSource ? (
                <p>
                  {t('extra', {
                    amount: units(gasSource.amount, gasSource.asset),
                    chain: gasSource.asset.chainId,
                  })}
                </p>
              ) : null}
            </>
          ) : selected && !problem ? (
            <p role="status">{t('quoting')}</p>
          ) : null}
        </>
      ) : null}
      {(pending || busy || status.recoveryChecking) && (
        <p role="status">{status.statusMsg || t('checking')}</p>
      )}
      {shortfall === 0n &&
        !pending &&
        !status.recoveryChecking &&
        !status.activity.loading &&
        !problem &&
        !busy &&
        !status.finalizationError && <p>{t('noPending')}</p>}
      {problem && <p role="alert">{problem}</p>}
      {status.recoveryError && !busy && (
        <Button data-testid="button:funding-check-status" onClick={() => void flow.refreshStatus()}>
          {t('check')}
        </Button>
      )}
      {status.finalizationError ? (
        <Button data-testid="button:funding-check" onClick={flow.retryFinalization}>
          {t('receipt')}
        </Button>
      ) : (
        (review || retry) && (
          <WalletInteractionButtonWithLocales
            data-testid="button:funding-submit"
            disabled={busy || !flow.canExecute || (!retry && !ready)}
            onClick={submit}
          >
            {retry ? t('resume') : t('confirm')}
          </WalletInteractionButtonWithLocales>
        )
      )}
      {!busy && (
        <Button data-testid="button:funding-back" variant="ghost" onClick={onCancel}>
          {t('back')}
        </Button>
      )}
    </div>
  );
}
