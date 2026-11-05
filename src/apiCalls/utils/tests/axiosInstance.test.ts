import axios from 'axios';
import { axiosInstance } from '../axiosInstance';

describe('axiosInstance.get', () => {
  afterEach(() => jest.restoreAllMocks());

  it('passes timeout, params, baseURL and signal to the request', async () => {
    const request = jest.spyOn(axios, 'request').mockResolvedValue({
      data: new TextEncoder().encode(JSON.stringify({ ok: true })).buffer,
      status: 200,
      statusText: 'OK',
      headers: { 'content-type': 'application/json' }
    });
    const controller = new AbortController();

    const response = await axiosInstance.get('https://api.example/accounts', {
      timeout: 4000,
      params: { withGuardianInfo: true },
      baseURL: 'https://api.example',
      signal: controller.signal
    });

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://api.example/accounts',
        timeout: 4000,
        params: { withGuardianInfo: true },
        baseURL: 'https://api.example',
        signal: controller.signal
      })
    );
    expect(response.data).toEqual({ ok: true });
  });

  it('logs a failed request without its headers or query', async () => {
    const error = Object.assign(new Error('Network Error'), {
      config: { headers: { Authorization: 'Bearer secret-token' } }
    });
    jest.spyOn(axios, 'request').mockRejectedValue(error);
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => null);

    await expect(
      axiosInstance.get('https://api.example/accounts?token=abc')
    ).rejects.toBeDefined();

    const logged = JSON.stringify(consoleError.mock.calls);
    expect(logged).not.toContain('secret-token');
    expect(logged).not.toContain('token=abc');
    expect(logged).toContain('https://api.example/accounts');
  });
});
