import { ActionModuleRow } from '@/components/ActionModule';
import ActionModuleFeeRow from '@/components/ActionModuleFeeRow';
import { NodeContributorList } from '@/components/NodeCard';
import { getTotalStakedAmountForAddressFormatted } from '@/components/getTotalStakedAmountForAddressFormatted';
import { useUser } from '@/providers/user-provider';
import { useStakingToken } from '@session/contracts/hooks/StakingTokens';
import type { Stake } from '@session/staking-api-js/schema';
import { PubKey } from '@session/ui/components/PubKey';
import { LoadingText } from '@session/ui/components/loading-text';
import { PubkeyWithEns } from '@session/wallet/components/PubkeyWithEns';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

export default function NodeActionModuleInfo({
  node,
  fee,
  gasAmount,
  gasPrice,
}: {
  node: Stake;
  fee: bigint | null;
  gasAmount: bigint | null;
  gasPrice: bigint | null;
}) {
  const dictionary = useTranslations('nodeCard.staked.requestExit.dialog.write');
  const dictionaryActionModulesNode = useTranslations('actionModules.node');
  const sessionNodeDictionary = useTranslations('sessionNodes.general');
  const { activeAddress } = useUser();
  const { token } = useStakingToken(node.staking_token);
  const amountStakedFormatted = useMemo(
    () => getTotalStakedAmountForAddressFormatted(node.contributors, activeAddress, token),
    [node.contributors, activeAddress, token]
  );

  return (
    <div className="flex flex-col gap-4">
      <ActionModuleRow
        label={dictionaryActionModulesNode('contributors')}
        tooltip={dictionaryActionModulesNode('contributorsTooltip')}
      >
        <span className="flex flex-row flex-wrap items-center gap-2 align-middle">
          <NodeContributorList
            contributors={node.contributors}
            userAddress={activeAddress}
            operatorAddress={node.operator_address}
            forceExpand
            token={token}
          />
        </span>
      </ActionModuleRow>
      <ActionModuleRow
        label={sessionNodeDictionary('publicKeyShort')}
        tooltip={sessionNodeDictionary('publicKeyDescription')}
      >
        <PubKey pubKey={node.service_node_pubkey} force="collapse" alwaysShowCopyButton />
      </ActionModuleRow>
      <ActionModuleRow
        label={sessionNodeDictionary('operatorAddress')}
        tooltip={sessionNodeDictionary('operatorAddressTooltip')}
      >
        <PubkeyWithEns pubKey={node.operator_address} force="collapse" alwaysShowCopyButton />
      </ActionModuleRow>
      <ActionModuleRow
        label={dictionary('amountStaked')}
        tooltip={dictionary(
          'amountStakedTooltip',
          token ? { tokenSymbol: token.symbol } : undefined
        )}
      >
        {amountStakedFormatted ?? <LoadingText />}
      </ActionModuleRow>
      <ActionModuleFeeRow fee={fee} gasAmount={gasAmount} gasPrice={gasPrice} />
    </div>
  );
}
