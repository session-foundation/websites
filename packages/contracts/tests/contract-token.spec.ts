import { RpcRequestError, zeroAddress } from 'viem';
import { getCallError, getContractError } from 'viem/utils';
import { ServiceNodeContributionAbi } from '../abis';
import { readContributionContractToken } from '../contract-token';

const SESH = '0x42C2e650d8DBc8b04756417Be2445ead4185eDe5';
const FOLD = '0xbA8348828e7Ba0B9b914c50CF8B81C2A539243f7';

/** What `readContract` throws for a function the contract does not have. */
const missing = () =>
  Promise.reject(
    getContractError(
      getCallError(
        new RpcRequestError({ body: {}, error: { code: -32000, message: 'execution reverted' }, url: 'http://127.0.0.1:8545' }),
        {}
      ),
      { abi: ServiceNodeContributionAbi, address: zeroAddress, functionName: 'TOKEN', args: [] }
    )
  );

const contractWith = (getters: Partial<Record<'TOKEN' | 'SESH', string>>) => (name: 'TOKEN' | 'SESH') =>
  getters[name] ? Promise.resolve(getters[name] as `0x${string}`) : missing();

describe('readContributionContractToken', () => {
  test('is what TOKEN() answers', async () => {
    expect(await readContributionContractToken(contractWith({ TOKEN: FOLD }), SESH)).toBe(FOLD);
  });

  test('is what SESH() answers on an upgraded contract that kept the old getter name', async () => {
    expect(await readContributionContractToken(contractWith({ SESH: FOLD }), SESH)).toBe(FOLD);
  });

  test('is null for a contract from before the upgrade, whose SESH() is SESH', async () => {
    expect(await readContributionContractToken(contractWith({ SESH: SESH.toLowerCase() }), SESH)).toBeNull();
  });

  test('is null for a contract with neither getter', async () => {
    expect(await readContributionContractToken(contractWith({}), SESH)).toBeNull();
  });

  test('ignores a failed SESH() read when TOKEN() answers', async () => {
    const read = (name: 'TOKEN' | 'SESH') =>
      name === 'TOKEN' ? Promise.resolve(FOLD as `0x${string}`) : Promise.reject(new Error('request failed'));
    expect(await readContributionContractToken(read, SESH)).toBe(FOLD);
  });

  test('fails when the TOKEN() read fails for another reason than a missing getter', async () => {
    const read = (name: 'TOKEN' | 'SESH') =>
      name === 'TOKEN' ? Promise.reject(new Error('request failed')) : Promise.resolve(FOLD as `0x${string}`);
    await expect(readContributionContractToken(read, SESH)).rejects.toThrow('request failed');
  });

  test('sends both reads before either answers', async () => {
    const asked: string[] = [];
    const read = (name: 'TOKEN' | 'SESH') => {
      asked.push(name);
      return new Promise<`0x${string}`>(() => {});
    };
    void readContributionContractToken(read, SESH);
    expect(asked.sort()).toEqual(['SESH', 'TOKEN']);
  });
});
