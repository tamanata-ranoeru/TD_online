/**
 * 送るメッセージ。段階 2 で docs/NETWORK.md の一覧に合わせて判別共用体で定義する
 * (docs/TODO.md の 3-2)。それまでは種類だけを持つ形にしておく
 */
export type WireMessage = { kind: string };
