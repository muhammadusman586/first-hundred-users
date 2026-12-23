const css = `*{box-sizing:border-box}body{margin:0;font:17px/1.5 system-ui;color:#23301f;background:#fffdf5}header{display:flex;gap:24px;align-items:center;padding:16px 24px;border-bottom:1px solid #e6dfc4}header a{color:inherit}header b{font-size:20px;margin-right:auto}main{max-width:860px;margin:auto;padding:32px 24px 120px}h1{font-size:38px;line-height:1.1;margin:0 0 12px}.go{display:inline-block;background:#2f6b2c;color:#fff;border:0;border-radius:8px;padding:13px 22px;font:600 17px system-ui;text-decoration:none;cursor:pointer}.box{display:flex;gap:20px;border:1px solid #e6dfc4;border-radius:10px;padding:20px;margin:16px 0;align-items:center;flex-wrap:wrap}.box>div:nth-child(2){flex:1;min-width:180px}.pic{font-size:54px}label{display:block;margin:14px 0 4px;font-weight:600}input[type=text],input[type=tel]{width:100%;max-width:440px;padding:11px;font:17px system-ui;border:1px solid #9aa48f;border-radius:6px}.faint{font-size:10px;color:#cfcbb8}.bad{color:#a11b1b;font-weight:600}.cookie{display:none}footer{padding:24px;border-top:1px solid #e6dfc4}@media(max-width:600px){h1{font-size:30px}header{gap:14px;padding:14px 16px}.cookie{display:block;position:fixed;left:0;right:0;bottom:0;height:46vh;background:#24331f;color:#fff;padding:22px;z-index:9}.cookie i{position:absolute;right:10px;top:6px;font:12px system-ui;color:#41533b;cursor:pointer}}`;

const safe = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const boxes = [
  { id: "chaunsa", name: "Chaunsa", price: 2400, note: "Very sweet, soft and juicy" },
  { id: "sindhri", name: "Sindhri", price: 2100, note: "Large, mild and smooth" },
];

export function page(url: URL, broken: boolean) {
  const q = url.searchParams;
  const pick = boxes.find((b) => b.id === q.get("box"));
  const detail = (text: string) => `<p class="${broken ? "faint" : ""}">${text}</p>`;
  const basket = `/basket${pick ? `?box=${pick.id}` : ""}`;
  const nav = `<header><b>Aam Ghar</b>${broken ? "" : `<a href="/boxes${pick ? `?box=${pick.id}` : ""}">Shop mangoes</a>`}<a href="/delivery${pick && !broken ? `?box=${pick.id}` : ""}">Delivery areas</a><a href="${basket}">${broken ? "◫" : `Basket (${pick ? 1 : 0})`}</a></header>`;
  const cookie = broken
    ? `<div class="cookie" id="c"><i onclick="document.getElementById('c').remove()">x</i><b>We value your privacy</b><p>We use cookies to remember your basket. By staying on this site you agree to our use of cookies and similar technologies.</p></div>`
    : "";
  const wrap = (title: string, body: string, status = 200) => ({
    status,
    html: `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | Aam Ghar</title><style>${css}</style><body>${nav}<main>${body}</main><footer>Aam Ghar, Multan. Call 061 555 0100, 9 am to 6 pm.</footer>${cookie}</body></html>`,
  });
  const fee = broken ? 950 : 200;

  if (url.pathname === "/")
    return wrap(
      "Mangoes from Multan",
      `<h1>Mangoes picked this morning in Multan</h1><p>We pack them the same day and bring them to your door.</p><div class="pic">🥭🥭🥭</div>${broken ? `<a class="go" href="/boxes">Begin the journey</a>` : `<a class="go" href="/boxes">Shop mango boxes</a><p>Delivery is Rs 200 everywhere in Pakistan.</p>`}`,
    );

  if (url.pathname === "/boxes")
    return wrap(
      "Boxes",
      `<h1>Choose a box</h1>${pick && !broken ? `<p><b>${pick.name} is in your basket.</b> <a class="go" href="${basket}">Go to basket</a></p>` : ""}${boxes.map((b) => `<div class="box"><div class="pic">🥭</div><div><b>${b.name}</b><div>${b.note}</div>${detail("5 kg box, 12 to 15 mangoes. Delivered in 2 to 3 days.")}</div><div><b>Rs ${b.price}</b></div>${broken ? `<div class="go" onclick="location.href='/boxes?box=${b.id}'">Add</div>` : `<a class="go" href="/boxes?box=${b.id}">Add to basket</a>`}</div>`).join("")}${broken ? "" : `<p>Delivery is Rs ${fee} per order.</p>`}`,
    );

  if (url.pathname === "/basket")
    return wrap(
      "Basket",
      pick
        ? `<h1>Your basket</h1><div class="box"><div class="pic">🥭</div><div><b>${pick.name}, 5 kg</b></div><b>Rs ${pick.price}</b></div>${broken ? "" : `<p>Delivery Rs ${fee}. <b>Total Rs ${pick.price + fee}</b></p>`}<a class="go" href="/details?box=${pick.id}">Continue</a>`
        : `<h1>Your basket is empty</h1><a class="go" href="/boxes">See mango boxes</a>`,
    );

  if (url.pathname === "/details" && pick) {
    const name = q.get("name") ?? "",
      address = q.get("address") ?? "",
      phone = q.get("phone") ?? "";
    const sent = q.has("name");
    const digits = phone.replace(/\D/g, "");
    const phoneOk = broken ? /^\+92/.test(phone) && digits.length === 12 : digits.length >= 7;
    if (sent && name && address && phoneOk)
      return wrap(
        "Check your order",
        `<h1>Check your order</h1><p>${pick.name}, 5 kg: Rs ${pick.price}</p><p>Delivery: Rs ${fee}</p><p><b>Total: Rs ${pick.price + fee}</b></p><p>To: ${safe(name)}, ${safe(address)}</p><p>You pay in cash when it arrives.</p><button class="go" onclick="${broken ? "setTimeout(()=>location.href='/thanks',7000)" : "this.textContent='Placing your order…';this.disabled=true;setTimeout(()=>location.href='/thanks',800)"}">Place order</button>`,
      );
    const problems = !sent
      ? ""
      : broken
        ? `<p class="bad">Invalid input</p>`
        : `<p class="bad">${!name ? "Enter your name. " : ""}${!address ? "Enter your address. " : ""}${!phoneOk ? "Enter a phone number with at least 7 digits." : ""}</p>`;
    return wrap(
      "Your details",
      `<h1>Where should we bring it?</h1>${problems}<form action="/details"><input type="hidden" name="box" value="${pick.id}"><label for="n">Full name</label><input id="n" type="text" name="name" value="${safe(name)}"><label for="a">Address</label><input id="a" type="text" name="address" value="${safe(address)}"><label for="p">Phone</label>${broken ? "" : `<div>Any format is fine. The driver calls before arriving.</div>`}<input id="p" type="tel" name="phone" value="${safe(phone)}"><p><button class="go">${broken ? "Continue" : "Continue to check order"}</button></p></form>`,
    );
  }
  if (url.pathname === "/thanks")
    return wrap(
      "Thank you",
      `<h1>Your order is placed</h1><p>Order 4471. We will call you before we deliver, in 2 to 3 days.</p>`,
    );
  if (url.pathname === "/delivery" && !broken)
    return wrap(
      "Delivery areas",
      `<h1>Delivery areas</h1><p>We deliver everywhere in Pakistan in 2 to 3 days for Rs ${fee}.</p><a class="go" href="/boxes">Shop mango boxes</a>`,
    );
  return wrap("Not found", `<h1>404</h1><p>Page not found.</p>`, 404);
}
