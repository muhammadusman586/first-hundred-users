import { chromium, devices, type Browser, type BrowserContext, type Page } from "playwright";
import sharp from "sharp";
import { openGate } from "./gate";
import { sameSite } from "./guard";
import type { Box, Persona } from "./types";

export type Thing = { ref: number; kind: string; text: string; reach: boolean; submits: boolean; value: string; box: Box };
export type View = { url: string; title: string; image: Buffer; raw: Buffer; things: Thing[]; above: boolean; below: boolean };

export async function launch() {
  const gate = await openGate();
  const browser = await chromium.launch({
    proxy: { server: `http://127.0.0.1:${gate.port}`, bypass: "<-loopback>" },
    args: ["--disable-dev-shm-usage", "--disable-quic", "--webrtc-ip-handling-policy=disable_non_proxied_udp"],
  });
  browser.on("disconnected", () => gate.close());
  return browser;
}

const screens = {
  laptop: { viewport: { width: 1280, height: 720 } },
  phone: { ...devices["Pixel 7"], viewport: { width: 390, height: 760 }, deviceScaleFactor: 1.5 },
  "small phone": { ...devices["Pixel 7"], viewport: { width: 340, height: 600 }, deviceScaleFactor: 1.5 },
};

function readPage({ weak }: { weak: boolean }) {
  const vw = innerWidth, vh = innerHeight;
  const light = (c: number[]) => {
    const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const pen = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
  const rgba = (color: string) => {
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = color;
    pen.fillRect(0, 0, 1, 1);
    return [...pen.getImageData(0, 0, 1, 1).data];
  };
  const readable = (el: Element) => {
    const style = getComputedStyle(el);
    if (parseFloat(style.fontSize) < 13) return false;
    let at: Element | null = el;
    let back = [255, 255, 255];
    while (at) {
      const c = rgba(getComputedStyle(at).backgroundColor);
      if (c[3] > 200) { back = c.slice(0, 3); break; }
      at = at.parentElement;
    }
    const a = light(rgba(style.color).slice(0, 3)), b = light(back);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 3;
  };
  document.querySelectorAll("[data-fhu]").forEach((el) => el.removeAttribute("data-fhu"));
  const natural = "a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=tab],[role=checkbox],[role=radio],[role=switch],[role=menuitem],[role=option],[contenteditable=true]";
  const found = new Set<Element>(document.querySelectorAll(natural));
  for (const el of document.querySelectorAll("body *")) {
    if (found.size > 400) break;
    if (getComputedStyle(el).cursor !== "pointer") continue;
    if (el.parentElement && getComputedStyle(el.parentElement).cursor === "pointer") continue;
    if (el.closest(natural) || el.querySelector(natural)) continue;
    found.add(el);
  }
  const things: Thing[] = [];
  for (const el of found) {
    const field = el as HTMLInputElement;
    const label = field.labels?.[0];
    let r = el.getBoundingClientRect();
    if ((r.width < 4 || r.height < 4 || getComputedStyle(el).opacity === "0") && label) r = label.getBoundingClientRect();
    const left = Math.max(r.left, 0), right = Math.min(r.right, vw), top = Math.max(r.top, 0), bottom = Math.min(r.bottom, vh);
    if (right - left < 4 || bottom - top < 4 || getComputedStyle(el).visibility === "hidden") continue;
    const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    if (!hit || !(el === hit || el.contains(hit) || hit.contains(el) && hit !== document.body && hit !== document.documentElement && hit.clientWidth * hit.clientHeight < r.width * r.height * 3 || label?.contains(hit))) continue;
    const tag = el.tagName.toLowerCase();
    const type = tag === "input" ? field.type : tag;
    const button = ["submit", "button", "reset"].includes(type) && tag === "input";
    const typed = ["input", "textarea", "select"].includes(tag) && !button;
    const nearby = typed ? label?.innerText || field.placeholder || "" : button ? field.value : (el as HTMLElement).innerText || "";
    const clean = nearby.replace(/\s+/g, " ").trim().slice(0, 90);
    const text = !clean ? "(no words on it)" : weak && !readable(typed && label ? label : el) ? "(too small or pale to read)" : clean;
    const ref = things.length + 1;
    el.setAttribute("data-fhu", String(ref));
    const checked = ["checkbox", "radio"].includes(type) ? (field.checked ? "ticked" : "not ticked") : "";
    const value = typed ? checked || (type === "password" ? "•".repeat(field.value.length) : tag === "select" ? (el as HTMLSelectElement).selectedOptions[0]?.text ?? "" : field.value).slice(0, 80) : "";
    const options = tag === "select" ? ` with choices: ${[...(el as HTMLSelectElement).options].slice(0, 15).map((o) => o.text).join(" / ")}` : "";
    const form = field.form;
    const harmless = !!form && (form.matches("[role=search]") || !!form.querySelector("[type=search]") || form.getAttribute("method")?.toLowerCase() === "get" && !form.querySelector("[type=password],[type=email],[type=tel]"));
    const submits = !!form && !harmless && (type === "submit" || tag === "button" && field.type === "submit");
    things.push({
      ref, kind: (type === "a" ? "link" : typed ? `${type} field` : ["checkbox", "radio"].includes(type) ? type : "button") + options,
      text, value, submits, reach: (el as HTMLElement).tabIndex >= 0 && !field.disabled,
      box: { x: left, y: top, w: right - left, h: bottom - top, vw, vh },
    });
    if (things.length >= 60) break;
  }
  const page = document.scrollingElement!;
  return { title: document.title, things, above: page.scrollTop > 8, below: page.scrollTop + vh < page.scrollHeight - 8 };
}

export class Visitor {
  notes: string[] = [];
  private inside = false;
  private last = "";
  private constructor(private context: BrowserContext, public page: Page, private home: URL, private who: Persona) {}

  static async enter(browser: Browser, home: URL, who: Persona) {
    const context = await browser.newContext({ ...screens[who.device], serviceWorkers: "block", acceptDownloads: false, locale: "en-US" });
    context.setDefaultTimeout(8_000);
    await context.addInitScript({ content: "globalThis.__name ??= (f) => f;" });
    const page = await context.newPage();
    const visitor = new Visitor(context, page, home, who);
    await context.route("**/*", async (route) => {
      const request = route.request();
      if (request.isNavigationRequest() && request.frame() === visitor.page.mainFrame() && visitor.inside) {
        const url = new URL(request.url());
        if (!sameSite(visitor.home, url)) {
          visitor.notes.push(`That link goes to another website (${url.hostname}). You came back.`);
          return route.abort("aborted");
        }
      }
      return route.continue();
    });
    page.on("dialog", (dialog) => {
      visitor.notes.push(`A browser message appeared: "${dialog.message().slice(0, 160)}"`);
      void dialog.accept().catch(() => {});
    });
    context.on("page", async (extra) => {
      if (extra === page) return;
      await extra.waitForLoadState("domcontentloaded", { timeout: 5000 }).catch(() => {});
      const url = extra.url();
      await extra.close().catch(() => {});
      if (/^https?:/.test(url) && sameSite(visitor.home, new URL(url))) await page.goto(url).catch(() => {});
      else visitor.notes.push("A new tab opened with another website. You closed it.");
    });
    if (who.line === "slow") {
      const wire = await context.newCDPSession(page);
      await wire.send("Network.enable");
      await wire.send("Network.emulateNetworkConditions", { offline: false, latency: 300, downloadThroughput: 90_000, uploadThroughput: 45_000 });
    }
    return visitor;
  }

  async open() {
    const started = Date.now();
    const response = await this.page.goto(this.home.href, { waitUntil: "domcontentloaded", timeout: 45_000 });
    if (!response || response.status() >= 500) throw new Error(`The site answered with an error (${response?.status() ?? "none"})`);
    this.home = new URL(this.page.url());
    if (!/^https?:$/.test(this.home.protocol)) throw new Error("The site did not open");
    this.inside = true;
    await this.settle();
    this.lateness(started);
  }

  private lateness(started: number) {
    const seconds = Math.round((Date.now() - started) / 1000);
    if (seconds >= 5) this.notes.push(`You waited about ${seconds} seconds for this.`);
  }

  private async settle() {
    await this.page.waitForLoadState("domcontentloaded", { timeout: 15_000 }).catch(() => {});
    await this.page.waitForLoadState("networkidle", { timeout: 3_000 }).catch(() => {});
    await this.page.waitForTimeout(500);
    const now = this.page.url();
    if (/^https?:/.test(now) && !sameSite(this.home, new URL(now))) {
      this.notes.push(`You were sent to another website (${new URL(now).hostname}). You came back.`);
      await this.page.goto(this.last || this.home.href, { waitUntil: "domcontentloaded" }).catch(() => {});
    } else if (/^https?:/.test(now)) this.last = now;
  }

  async look(): Promise<View> {
    const read = () => this.page.evaluate(readPage, { weak: this.who.sight === "weak" });
    const seen = await read().catch(async () => { await this.settle(); return read(); });
    const raw = await this.page.screenshot({ type: "jpeg", quality: 65, scale: "css", animations: "disabled", caret: "hide" });
    const image = this.who.sight === "weak" ? await sharp(raw).blur(this.who.device === "laptop" ? 1.5 : 1.1).linear(0.72, 45).jpeg({ quality: 70 }).toBuffer() : raw;
    return { ...seen, url: this.page.url(), image, raw };
  }

  async act(kind: string, thing: Thing | undefined, text: string) {
    const page = this.page, started = Date.now();
    const target = thing ? page.locator(`[data-fhu="${thing.ref}"]`) : undefined;
    const middle = thing ? [thing.box.x + thing.box.w / 2, thing.box.y + thing.box.h / 2] as const : undefined;
    const press = async () => {
      if (this.who.hands === "keyboard") {
        await target!.focus();
        await page.keyboard.press(/checkbox|radio/.test(thing!.kind) ? "Space" : "Enter");
      } else if (this.who.hands === "touch") await page.touchscreen.tap(...middle!);
      else await page.mouse.click(...middle!);
    };
    if (kind === "click") await press();
    if (kind === "type") {
      if (thing!.kind.startsWith("select")) await target!.selectOption({ label: text }).catch(() => { this.notes.push(`"${text}" is not one of the choices.`); });
      else {
        if (this.who.hands === "keyboard") await target!.focus();
        else await press();
        if (/^(date|time|month|week|color|range|datetime-local) /.test(thing!.kind)) await target!.fill(text).catch(() => { this.notes.push(`The field did not accept "${text}".`); });
        else {
          await page.keyboard.press("ControlOrMeta+A");
          await page.keyboard.type(text, { delay: 8 });
        }
      }
    }
    if (kind === "scroll_down" || kind === "scroll_up") {
      await page.evaluate((way) => {
        const tall = [...document.querySelectorAll("*")].filter((el) => el.scrollHeight > el.clientHeight + 40 && el.clientHeight > innerHeight * 0.4 && /auto|scroll/.test(getComputedStyle(el).overflowY));
        const box = document.scrollingElement!;
        (box.scrollHeight > innerHeight + 8 ? box : tall[0] ?? box).scrollBy({ top: way * innerHeight * 0.75, behavior: "instant" });
      }, kind === "scroll_down" ? 1 : -1);
    }
    if (kind === "back") await page.goBack({ timeout: 10_000 }).catch(() => {});
    if (kind === "wait") await page.waitForTimeout(3000);
    await this.settle();
    if (["click", "back"].includes(kind)) this.lateness(started);
  }

  takeNotes() {
    return this.notes.splice(0);
  }
  leave() {
    return this.context.close().catch(() => {});
  }
}
