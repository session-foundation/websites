import type { BLSPublicKey, Ed25519PublicKey } from '@session/util-crypto/keys';
import { useMemo } from 'react';
import type { Address } from 'viem';
import {
  type Bls381Registration,
  encodeAddBls381PubKeyArgs,
  encodeAddBlsPubKeyArgs,
  useBls381Active,
} from './ServiceNodeRewards';
import { STAKING_LANE } from './StakingTokens';
import { type ContractWriteQueryProps, useContractWriteQuery } from './useContractWriteQuery';
import { useEstimateContractFee } from './useEstimateContractFee';

export type UseCreateOpenNode = ContractWriteQueryProps & {
  createOpenNode: () => void;
};

type UseCreateOpenNodeParams = {
  blsPubKey: BLSPublicKey;
  blsSignature: string;
  nodePubKey: Ed25519PublicKey;
  userSignature: string;
  /** Required after the switch to BLS12-381, when the BN254 keys above are no longer taken */
  bls381?: Bls381Registration;
  autoStart: boolean;
  reservedContributors: Array<{
    addr: Address;
    amount: bigint;
  }>;
  fee: number;
  /** The token the contract takes */
  lane: STAKING_LANE;
};

/**
 * The factory calls that create a contribution contract: today's factory's `deploy` with the BN254
 * keys before the switch to BLS12-381, and the upgraded factory's `deploySESH` or `deployFOLD` with the
 * BLS12-381 keys after it. Only the call for the contract's current mode has arguments.
 */
function useCreateOpenNodeCalls({
  blsPubKey,
  blsSignature,
  nodePubKey,
  userSignature,
  bls381,
  autoStart,
  reservedContributors,
  fee,
  lane,
}: UseCreateOpenNodeParams) {
  const { bls381Active } = useBls381Active();
  return useMemo(() => {
    // The contract takes `manualFinalize`, the inverse of `autoStart`
    const manualFinalize = !autoStart;
    const functionName =
      lane === STAKING_LANE.NEW_TOKEN ? ('deployFOLD' as const) : ('deploySESH' as const);
    // Until the switch is read, neither form is known to be the one the factory takes
    if (bls381Active === undefined) return { bls381Active, functionName };
    if (bls381Active) {
      if (!bls381) return { bls381Active, functionName };
      const { encodedBlsPubKey, encodedBlsSignature, encodedNodeParams } =
        encodeAddBls381PubKeyArgs({ bls381, nodePubKey, fee });
      return {
        bls381Active,
        functionName,
        args: [
          encodedBlsPubKey,
          encodedBlsSignature,
          encodedNodeParams,
          reservedContributors,
          manualFinalize,
        ] as const,
      };
    }
    const { encodedBlsPubKey, encodedBlsSignature, encodedNodeParams } = encodeAddBlsPubKeyArgs({
      blsPubKey,
      blsSignature,
      nodePubKey,
      userSignature,
      fee,
    });
    return {
      bls381Active: false,
      functionName,
      legacyArgs: [
        encodedBlsPubKey,
        encodedBlsSignature,
        encodedNodeParams,
        reservedContributors,
        manualFinalize,
      ] as const,
    };
  }, [
    bls381Active,
    blsPubKey,
    blsSignature,
    nodePubKey,
    userSignature,
    bls381,
    autoStart,
    reservedContributors,
    fee,
    lane,
  ]);
}

export function useCreateOpenNode(params: UseCreateOpenNodeParams): UseCreateOpenNode {
  const calls = useCreateOpenNodeCalls(params);

  const legacy = useContractWriteQuery({
    contract: 'ServiceNodeContributionFactoryLegacy',
    functionName: 'deploy',
    args: calls.legacyArgs,
    enabled: calls.bls381Active === false,
  });
  const upgraded = useContractWriteQuery({
    contract: 'ServiceNodeContributionFactory',
    functionName: calls.functionName,
    args: calls.args,
    enabled: calls.bls381Active && !!calls.args,
  });

  const { simulateAndWriteContract, ...rest } = calls.bls381Active ? upgraded : legacy;
  return {
    createOpenNode: simulateAndWriteContract,
    ...rest,
  };
}

export function useCreateOpenNodeFeeEstimate(params: UseCreateOpenNodeParams) {
  const calls = useCreateOpenNodeCalls(params);

  const legacy = useEstimateContractFee({
    contract: 'ServiceNodeContributionFactoryLegacy',
    functionName: 'deploy',
    args: calls.legacyArgs,
    enabled: calls.bls381Active === false,
  });
  const upgraded = useEstimateContractFee({
    contract: 'ServiceNodeContributionFactory',
    functionName: calls.functionName,
    args: calls.args,
    enabled: calls.bls381Active && !!calls.args,
  });

  return calls.bls381Active ? upgraded : legacy;
}
