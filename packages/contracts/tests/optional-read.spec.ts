import {
  BaseError,
  ContractFunctionZeroDataError,
  HttpRequestError,
  RpcRequestError,
  zeroAddress,
} from 'viem';
import { getCallError, getContractError } from 'viem/utils';
import { ServiceNodeContributionAbi } from '../abis';
import { isMissingFunction, readIfImplemented } from '../optional-read';

const contract = {
  abi: ServiceNodeContributionAbi,
  address: zeroAddress,
  functionName: 'TOKEN',
  args: [],
};

/** What `readContract` throws when the node answers the call with a JSON-RPC error. */
const nodeError = (error: { code: number; message: string; data?: string }) =>
  getContractError(
    getCallError(new RpcRequestError({ body: {}, error, url: 'http://127.0.0.1:8545' }), {}),
    contract
  );

/** What `readContract` throws when the request itself fails. */
const requestError = (status: number) =>
  getContractError(
    getCallError(new HttpRequestError({ url: 'http://127.0.0.1:8545', status }), {}),
    contract
  );

describe('isMissingFunction', () => {
  test('a revert means the deployment has no such function, however the node reports it', () => {
    // anvil
    expect(isMissingFunction(nodeError({ code: 3, message: 'execution reverted', data: '0x' }))).toBe(true);
    // geth, for a revert without data
    expect(isMissingFunction(nodeError({ code: -32000, message: 'execution reverted' }))).toBe(true);
  });

  test('so does an empty return, as from an address without code', () => {
    const emptyReturn = new BaseError('read failed', {
      cause: new ContractFunctionZeroDataError({ functionName: 'TOKEN' }),
    });
    expect(isMissingFunction(emptyReturn)).toBe(true);
  });

  test('a failed request does not', () => {
    expect(isMissingFunction(requestError(429))).toBe(false);
    expect(isMissingFunction(requestError(503))).toBe(false);
    expect(isMissingFunction(nodeError({ code: -32005, message: 'rate limit exceeded' }))).toBe(false);
    expect(isMissingFunction(new Error('network down'))).toBe(false);
  });
});

describe('readIfImplemented', () => {
  test('gives the value, or null when the function is missing', async () => {
    await expect(readIfImplemented(async () => '0xToken')).resolves.toBe('0xToken');
    await expect(
      readIfImplemented(() => Promise.reject(nodeError({ code: -32000, message: 'execution reverted' })))
    ).resolves.toBeNull();
  });

  test('throws any other failure', async () => {
    const failed = requestError(429);
    await expect(readIfImplemented(() => Promise.reject(failed))).rejects.toBe(failed);
  });
});
