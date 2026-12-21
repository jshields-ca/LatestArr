import { isSignInError } from "@latestarr/adapter-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearProofs, fetchImage, proofAddress, serverProof, signIn, verifyServer } from "./pley-client.js";

const mockFetch = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", mockFetch);
  clearProofs();
});

afterEach(() => {
  vi.unstubAllGlobals();
  mockFetch.mockReset();
});

function jsonResponse(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body, headers: new Headers() };
}

// A key as Pley hands one out: 32 bytes in base64url.
const proofKey = Buffer.alloc(32, 7).toString("base64url");
const session = { token: "tok", username: "jo", serverId: "srv1", proofId: "s123", proofKey };

describe("signIn", () => {
  async function refusal(status: number, body: unknown, input = { username: "jo", password: "pw" }) {
    mockFetch.mockResolvedValueOnce(jsonResponse(body, status));
    return signIn("http://pley.lan:7539", input).catch((err: unknown) => err);
  }

  it("keeps the token, the account and the server's proof key, never the password", async () => {
    mockFetch
      .mockResolvedValueOnce(jsonResponse({ user: { id: 1, username: "jo" }, token: "tok" }))
      .mockResolvedValueOnce(jsonResponse({ server_id: "srv1", proof_id: "s123", proof_key: proofKey }));
    const result = await signIn("http://pley.lan:7539/", { username: "jo", password: "pw", code: "123456" });
    expect(result).toEqual({ token: "tok", username: "jo", serverId: "srv1", proofId: "s123", proofKey });

    const [url, init] = mockFetch.mock.calls[0] as [URL, RequestInit];
    expect(String(url)).toBe("http://pley.lan:7539/api/auth/login");
    expect(JSON.parse(String(init.body))).toEqual({ username: "jo", password: "pw", code: "123456" });
    // No Origin header, or Pley keeps the token in a cookie.
    expect(init.headers).not.toHaveProperty("Origin");
    const [keyUrl, keyInit] = mockFetch.mock.calls[1] as [URL, RequestInit];
    expect(String(keyUrl)).toBe("http://pley.lan:7539/api/server/proof-key");
    expect((keyInit.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });

  it("keeps just the server's id from a Pley older than proofs", async () => {
    mockFetch
      .mockResolvedValueOnce(jsonResponse({ user: { id: 1, username: "jo" }, token: "tok" }))
      .mockResolvedValueOnce(jsonResponse({ code: "not_found" }, 404))
      .mockResolvedValueOnce(jsonResponse({ id: "srv1", name: "Home" }));
    expect(await signIn("http://pley.lan:7539", { username: "jo", password: "pw" })).toEqual({
      token: "tok",
      username: "jo",
      serverId: "srv1",
    });
  });

  it("asks for the two-step code when the account has one", async () => {
    const err = await refusal(401, { code: "two_step", message: "code required" });
    expect(isSignInError(err) && err.needs).toBe("code");
    expect((err as Error).message).toMatch(/Two-step code/);
  });

  it("says a wrong two-step code was wrong", async () => {
    const err = await refusal(401, { code: "two_step" }, { username: "jo", password: "pw", code: "1" } as never);
    expect(isSignInError(err) && err.needs).toBe("code");
    expect((err as Error).message).toMatch(/didn't accept that two-step code/);
  });

  it("sends people to Pley to set two-step sign-in up", async () => {
    const err = await refusal(401, { code: "two_step_setup", setup: { secret: "x" } });
    expect(isSignInError(err)).toBe(true);
    expect((err as Error).message).toMatch(/Pley's web app/);
  });

  it("words a wrong password, a disabled account and too many tries", async () => {
    expect(((await refusal(401, { code: "unauthorized" })) as Error).message).toMatch(/username and password/);
    expect(((await refusal(403, { code: "forbidden" })) as Error).message).toMatch(/disabled/);
    expect(((await refusal(429, { code: "too_many_requests" })) as Error).message).toMatch(/wait a while/);
  });

  it("treats a server error as out of reach, not a refusal", async () => {
    const err = await refusal(503, { code: "unavailable", message: "busy" });
    expect(isSignInError(err)).toBe(false);
    expect((err as Error).message).toBe("Pley answered HTTP 503: busy");
  });
});

describe("verifyServer", () => {
  function answerChallenge(serverId = "srv1", address = "http://pley.lan:7539", key = proofKey) {
    mockFetch.mockImplementationOnce(async (url: URL) => {
      const challenge = url.searchParams.get("challenge")!;
      expect(url.searchParams.get("proof_id")).toBe("s123");
      return jsonResponse({ id: serverId, name: "Home", proof: serverProof(key, serverId, address, challenge), address });
    });
  }

  it("writes the address as Pley writes its issuer", () => {
    expect(proofAddress("http://Pley.LAN:7539/")).toBe("http://pley.lan:7539");
    expect(proofAddress("https://media.example.com:443/pley")).toBe("https://media.example.com");
  });

  it("accepts the server signed in to, and believes it for half an hour", async () => {
    answerChallenge();
    await verifyServer("http://pley.lan:7539", session);
    await verifyServer("http://pley.lan:7539/", session);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [URL, RequestInit];
    expect(url.searchParams.get("challenge")).toMatch(/^[\w-]{43}$/);
    expect(init.redirect).toBe("manual");
    // The challenge goes out without the token.
    expect(init.headers).not.toHaveProperty("Authorization");
  });

  it("refuses another server at the address", async () => {
    answerChallenge("srv2");
    await expect(verifyServer("http://pley.lan:7539", session)).rejects.toThrow(/another server answers/);
  });

  it("refuses a proof made with another key", async () => {
    answerChallenge("srv1", "http://pley.lan:7539", Buffer.alloc(32, 8).toString("base64url"));
    await expect(verifyServer("http://pley.lan:7539", session)).rejects.toThrow(/another server answers/);
  });

  it("names a proxy that passes on another Host", async () => {
    answerChallenge("srv1", "http://localhost:7539");
    await expect(verifyServer("http://pley.lan:7539", session)).rejects.toThrow(/proved itself for http:\/\/localhost:7539/);
  });

  it("refuses a server that won't prove itself, and passes on a 5xx as out of reach", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ code: "forbidden", message: "home network only" }, 403));
    await expect(verifyServer("http://pley.lan:7539", session)).rejects.toThrow(/wouldn't prove/);
    mockFetch.mockResolvedValueOnce(jsonResponse({}, 502));
    await expect(verifyServer("http://pley.lan:7539", session)).rejects.toThrow("Pley answered HTTP 502");
  });

  it("doesn't check a session from a Pley older than proofs", async () => {
    await verifyServer("http://pley.lan:7539", { token: "tok", username: "jo", serverId: "srv1" });
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe("fetchImage", () => {
  it("sends the token only to the source's own address", async () => {
    expect(await fetchImage("http://pley.lan:7539", "tok", "http://elsewhere.example/x.jpg")).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();

    mockFetch.mockResolvedValueOnce(new Response(new Uint8Array([1, 2]), { headers: { "content-type": "image/jpeg" } }));
    const image = await fetchImage("http://pley.lan:7539", "tok", "http://pley.lan:7539/api/items/1/images/poster?w=300");
    expect(image).toEqual({ data: new Uint8Array([1, 2]), contentType: "image/jpeg" });
    expect((mockFetch.mock.calls[0]![1] as RequestInit).headers).toMatchObject({ Authorization: "Bearer tok" });
  });
});
