/**
 * Casino Slot API Integration — Node.js 20+ reference client (ESM).
 * Seamless wallet: launch URL builder + webhook signature verification.
 *
 * Run: node --input-type=module examples/nodejs/slotApiClient.js
 */

import crypto from "node:crypto";

export class SlotApiClient {
  /** @param {{baseUrl: string, secretKey: string, timeoutMs?: number}} opts */
  constructor({ baseUrl, secretKey, timeoutMs = 10_000 }) {
    if (!baseUrl || !secretKey) {
      throw new Error("baseUrl and secretKey are required");
    }
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.secretKey = secretKey;
    this.timeoutMs = timeoutMs;
  }

  /** @param {Record<string, unknown>} payload */
  createLaunchUrl(payload) {
    const required = ["player_id", "game_id", "currency", "locale"];
    for (const field of required) {
      if (!payload[field]) throw new Error(`missing field: ${field}`);
    }

    const body = { ...payload, timestamp: Math.floor(Date.now() / 1000) };
    body.signature = this.#sign(body);

    const qs = new URLSearchParams(
      Object.entries(body).map(([k, v]) => [k, String(v)])
    ).toString();

    return `${this.baseUrl}/launch?${qs}`;
  }

  /**
   * @param {Buffer|string} rawBody
   * @param {string} signatureHeader
   */
  verifyWebhook(rawBody, signatureHeader) {
    const computed = crypto
      .createHmac("sha256", this.secretKey)
      .update(rawBody)
      .digest("hex");

    const a = Buffer.from(computed, "utf8");
    const b = Buffer.from(signatureHeader, "utf8");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  /**
   * @param {Record<string, any>} tx
   * @param {(tx: Record<string, any>) => Promise<number>} walletHandler
   */
  async handleTransaction(tx, walletHandler) {
    const required = [
      "transaction_id",
      "round_id",
      "player_id",
      "action",
      "bet_amount",
      "win_amount",
      "currency",
    ];
    for (const field of required) {
      if (!(field in tx)) throw new Error(`missing transaction field: ${field}`);
    }

    const balance = await walletHandler(tx);
    return {
      status: "OK",
      transaction_id: tx.transaction_id,
      balance,
      currency: tx.currency,
    };
  }

  #sign(payload) {
    const canonical = Object.keys(payload)
      .sort()
      .reduce((acc, k) => ((acc[k] = payload[k]), acc), {});

    return crypto
      .createHmac("sha256", this.secretKey)
      .update(JSON.stringify(canonical))
      .digest("hex");
  }
}

// --- Demo ---
if (process.argv[1] && process.argv[1].endsWith("slotApiClient.js")) {
  const client = new SlotApiClient({
    baseUrl: process.env.SLOT_API_BASE_URL || "YOUR_API_BASE_URL",
    secretKey: process.env.SLOT_API_SECRET || "YOUR_SECRET_KEY",
  });

  console.log(
    client.createLaunchUrl({
      player_id: "usr_104928",
      game_id: "wanted_dead_or_a_wild",
      currency: "USDT",
      locale: "en",
    })
  );
}