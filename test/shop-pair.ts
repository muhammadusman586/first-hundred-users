import type { Issue } from "@/lib/types";

type Report = [title: string, path: string, notes: [seat: number, n: number, page: string, kind: string, target: string | null, snag: string][]];

function recorded(reports: Report[]) {
  const issues: Issue[] = reports.map(([title, page, notes], i) => ({
    id: String(i + 1), rank: i + 1, title, page, why: "", fix: "", stopped: 0,
    visitors: new Set(notes.map(([seat]) => seat)).size,
    evidence: notes.map(([seat, n]) => ({ visit: String(seat), n })),
  }));
  const steps = reports.flatMap(([, , notes]) => notes.map(([seat, n, page, snag_kind, target, snag]) =>
    ({ seat, visit_id: String(seat), n, page, snag_kind, target, snag })));
  return { issues, steps };
}

export const runac8612d2 = recorded([
  ["Form errors don’t identify what needs fixing", "/details", [
    [1, 9, "/details", "confusing", "Phone", "“Invalid input” doesn’t say which detail is wrong."],
    [2, 11, "/details", "confusing", "x", "“Invalid input” doesn’t say which detail is wrong."],
    [3, 9, "/details", "confusing", "Phone", "“Invalid input” doesn’t say which detail needs changing."],
    [5, 11, "/details", "confusing", "x", "“Invalid input” does not say which detail is wrong."],
    [8, 11, "/details", "confusing", "x", "“Invalid input” doesn’t say which detail needs fixing."],
    [9, 9, "/details", "confusing", "Phone", "“Invalid input” doesn't say which detail is wrong or how to fix it."],
  ]],
  ["Delivery coverage and charges aren’t shown before personal details", "/details", [
    [6, 7, "/details", "worry", null, "The details form asks for my address and phone without showing delivery charges or confirming the delivery area."],
    [10, 10, "/details", "worry", null, "The form asks for my address and phone without showing delivery coverage or charges."],
  ]],
  ["Placing an order gives no immediate feedback", "/details", [
    [3, 14, "/details", "worry", null, "After pressing Place order, there’s no confirmation or other change."],
    [5, 18, "/details", "confusing", null, "Place order did not show whether my order went through."],
    [9, 14, "/details", "worry", null, "After clicking “Place order,” there is no confirmation or indication that anything is happening."],
  ]],
  ["Add buttons are unreachable by keyboard", "/boxes", [
    [4, 2, "/boxes", "blocked", null, "Both Add buttons are unreachable by keyboard."],
  ]],
  ["Privacy notice button is hard to read", "/", [
    [7, 3, "/", "hard to read", null, "The button on the privacy message is too small and pale for me to read."],
  ]],
  ["Adding a box gives no visible confirmation", "/boxes", [
    [1, 3, "/boxes", "confusing", "◫", "After clicking Add, there’s no visible confirmation that the box was added."],
    [3, 3, "/boxes", "confusing", "◫", "After pressing Add, the page looks the same and I can’t tell whether my box was added."],
    [6, 5, "/boxes", "confusing", "◫", "After clicking “Add,” there’s no visible confirmation that the Sindhri box was added."],
    [9, 3, "/boxes", "confusing", "◫", "The Add button still looks the same, with no clear confirmation that the box was added."],
  ]],
  ["Dismissed cookie notice comes back", "/details", [
    [2, 6, "/details", "worry", "x", "The cookie notice has returned and covers the delivery form."],
    [5, 14, "/details", "worry", "x", "The privacy message has come back and covers the form again."],
    [10, 6, "/boxes", "worry", "x", "The cookie notice reappeared after I closed it and added the box."],
  ]],
  ["Delivery areas link opens a 404 page", "/delivery", [
    [6, 2, "/delivery", "broken", null, "The “Delivery areas” link opened a 404 page."],
    [7, 2, "/delivery", "broken", null, "Delivery areas opened a page saying “404 Page not found.”"],
    [10, 2, "/delivery", "broken", null, "The \"Delivery areas\" link opened a 404 page."],
  ]],
  ["Privacy notice covers the delivery form", "/details", [
    [8, 6, "/details", "blocked", "x", "The privacy notice covers the bottom of the form."],
  ]],
  ["Small, pale text under mango descriptions is hard to read", "/boxes", [
    [3, 2, "/boxes", "hard to read", "Add", "The pale small print under the mango descriptions is difficult to make out."],
  ]],
]);

export const run7f277012 = recorded([
  ["Checkout errors don’t say what to fix", "/details", [
    [1, 9, "/details", "confusing", "Phone", "“Invalid input” doesn’t say which detail is wrong."],
    [2, 11, "/details", "confusing", "x", "“Invalid input” doesn’t say which detail needs fixing."],
    [3, 9, "/details", "confusing", "Phone", "“Invalid input” does not say which detail is wrong."],
    [5, 11, "/details", "confusing", "x", "Invalid input does not say which detail is wrong."],
    [7, 16, "/details", "confusing", "(too small or pale to read)", "“Invalid input” does not say which detail is wrong."],
    [8, 11, "/details", "confusing", "x", "“Invalid input” doesn't say which detail needs fixing."],
    [9, 9, "/details", "confusing", "Phone", "“Invalid input” doesn't say which field needs correcting."],
    [10, 14, "/details", "confusing", "x", "“Invalid input” does not say which detail needs correcting."],
    [11, 9, "/details", "confusing", "Phone", "“Invalid input” doesn’t say which detail is wrong."],
    [12, 11, "/details", "confusing", "x", "“Invalid input” doesn’t say which detail is wrong."],
    [13, 9, "/details", "confusing", "Phone", "“Invalid input” doesn’t say which detail needs fixing."],
    [15, 11, "/details", "confusing", "x", "Invalid input does not say which detail is wrong."],
    [17, 17, "/details", "confusing", "(too small or pale to read)", "“Invalid input” does not say which detail is wrong."],
    [18, 11, "/details", "confusing", "x", "“Invalid input” doesn’t say which detail is wrong."],
    [19, 9, "/details", "confusing", "Phone", "“Invalid input” doesn't say which field is wrong or what format it expects."],
    [20, 14, "/details", "confusing", "x", "“Invalid input” doesn’t say which detail is wrong or how to fix it."],
    [21, 9, "/details", "confusing", "Phone", "“Invalid input” doesn't say which detail is wrong."],
    [22, 11, "/details", "confusing", "x", "“Invalid input” doesn’t say which detail is wrong."],
    [23, 9, "/details", "confusing", "Phone", "It says “Invalid input” but doesn’t say which detail is wrong."],
    [25, 11, "/details", "confusing", "x", "“Invalid input” does not say which detail is wrong."],
  ]],
  ["Delivery areas link leads to a missing page", "/delivery", [
    [4, 3, "/delivery", "broken", null, "Delivery areas opened a 404 Page not found."],
    [5, 16, "/delivery", "broken", null, "Delivery areas opens a page that says '404 Page not found.'"],
    [6, 3, "/delivery", "broken", null, "The “Delivery areas” link opened a 404 page, so I can’t check where they deliver."],
    [7, 2, "/delivery", "broken", null, "Delivery areas opened a page saying “404 Page not found.”"],
    [10, 2, "/delivery", "broken", null, "The “Delivery areas” link opened a 404 page."],
    [14, 3, "/delivery", "broken", null, "The Delivery areas link led to a 404 Page not found."],
    [16, 2, "/delivery", "broken", null, "The Delivery areas link opened a 404 Page not found."],
    [17, 2, "/delivery", "broken", null, "Delivery areas opens a page saying “404 Page not found.”"],
    [20, 2, "/delivery", "broken", null, "The “Delivery areas” link opened a 404 page."],
    [24, 3, "/delivery", "broken", null, "The Delivery areas link led to a 404 Page not found."],
  ]],
  ["Place order doesn’t show what happened", "/details", [
    [3, 14, "/details", "worry", null, "After I pressed “Place order,” there was no confirmation or other change."],
    [9, 14, "/details", "worry", null, "“Place order” gave no confirmation, so I can't tell whether the order went through."],
    [13, 14, "/details", "worry", null, "After I pressed “Place order,” there was no confirmation, so I don’t know if it went through."],
    [15, 18, "/details", "worry", "x", "I pressed Place order, but nothing changed. I do not know if my order went through."],
    [15, 21, "/basket", "worry", null, "Your basket is empty, but I did not see an order confirmation."],
    [19, 14, "/details", "worry", null, "“Place order” gave no confirmation, so I don't know whether the order went through."],
    [22, 18, "/details", "worry", "x", "“Place order” didn’t show a confirmation or change the page."],
    [23, 14, "/details", "worry", null, "After pressing “Place order,” there’s no confirmation that my order went through."],
    [25, 18, "/details", "worry", null, "Place order did not show if my order went through."],
  ]],
  ["Checkout asks for details before showing delivery costs", "/details", [
    [6, 7, "/details", "worry", null, "The form asks for my address and phone before showing the full price or delivery terms."],
    [10, 10, "/details", "worry", "Full name", "The form asks for my address and phone without showing the delivery cost."],
    [16, 7, "/details", "worry", null, "The form asks for my name, address and phone before showing the delivery cost or rules."],
  ]],
  ["Add doesn’t confirm the box is in the basket", "/boxes", [
    [1, 3, "/boxes", "confusing", "◫", "After clicking Add, there’s no visible confirmation that the box was added."],
    [3, 3, "/boxes", "confusing", "◫", "After I pressed Add, the page looks the same and I cannot tell if the box was added."],
    [6, 5, "/boxes", "confusing", "◫", "After clicking “Add,” there’s no visible confirmation that the Sindhri box was added."],
    [7, 8, "/boxes", "confusing", "◫", "After I pressed “Add,” I cannot see whether the box was added."],
    [9, 3, "/boxes", "confusing", "◫", "After clicking “Add,” there is no visible confirmation that the box was added."],
    [11, 3, "/boxes", "confusing", "◫", "After clicking Add, there’s no visible confirmation that the box was added."],
    [13, 3, "/boxes", "confusing", "◫", "The page looks the same after I pressed Add, so I’m not sure the box was added."],
    [16, 5, "/boxes", "confusing", "◫", "The Sindhri Add button still looks unchanged, with no visible confirmation."],
    [17, 9, "/boxes", "confusing", "◫", "After I pressed “Add,” I cannot see whether the box was added."],
    [19, 3, "/boxes", "confusing", "◫", "After clicking Add, there’s no visible confirmation that the Chaunsa box was added."],
    [21, 3, "/boxes", "confusing", "◫", "The Chaunsa Add button still says Add, with no confirmation that the box was added."],
    [23, 3, "/boxes", "confusing", "◫", "After I pressed Add, the page still looks the same, so I’m not sure the box was added."],
    [25, 4, "/boxes", "confusing", "◫", "I cannot tell if the box was added. The Add button still looks the same."],
  ]],
  ["Privacy notice comes back after dismissal", "/details", [
    [5, 6, "/details", "worry", "x", "The cookie message has appeared again and covers part of the form."],
    [8, 6, "/details", "worry", "x", "The privacy notice reappeared after I closed it."],
    [10, 6, "/boxes", "worry", "x", "The cookie notice reappeared after I added the box."],
    [17, 8, "/boxes", "worry", "(too small or pale to read)", "The cookie message came back after I added the box."],
    [20, 6, "/boxes", "worry", "x", "The cookie notice reappeared after I added the box, and I can’t see whether it was added."],
    [22, 6, "/details", "worry", "x", "The privacy notice reappeared and covers part of the delivery form."],
    [25, 6, "/details", "worry", "x", "The privacy message came back and covers the form."],
  ]],
  ["Privacy notice covers the boxes page on phones", "/boxes", [
    [2, 3, "/boxes", "blocked", "x", "The privacy message covers the lower half of the page."],
    [8, 3, "/boxes", "blocked", "x", "The privacy notice covers the lower half of the page."],
    [12, 3, "/boxes", "blocked", "x", "The privacy notice covers the lower half of the page."],
    [18, 3, "/boxes", "blocked", "x", "The privacy notice covers the lower half of the page."],
  ]],
  ["Keyboard users can’t reach the Add buttons", "/boxes", [
    [4, 2, "/boxes", "blocked", "Delivery areas", "Both Add buttons are unreachable with my keyboard."],
    [14, 2, "/boxes", "blocked", "Delivery areas", "Both Add buttons are unreachable with my keyboard."],
    [24, 2, "/boxes", "blocked", "Delivery areas", "Both Add buttons are unreachable with my keyboard."],
  ]],
  ["Privacy notice button is hard to read", "/", [
    [7, 3, "/", "hard to read", "(too small or pale to read)", "The button on the privacy message is too small for me to read."],
    [17, 3, "/", "hard to read", null, "The button on the cookie message is too small or pale for me to read."],
  ]],
  ["Small, pale text under box descriptions is hard to read", "/boxes", [
    [3, 2, "/boxes", "hard to read", "Add", "The pale small print beneath the mango description is hard to make out."],
    [13, 2, "/boxes", "hard to read", "Add", "The pale text beneath the Chaunsa description is too hard for me to make out."],
  ]],
  ["Basket icon is unclear", "/boxes", [
    [5, 4, "/boxes", "confusing", "◫", "I do not know what the small ◫ symbol means."],
    [15, 4, "/boxes", "confusing", "◫", "I cannot tell what the ◫ icon means."],
  ]],
]);

export const returnPaths: Record<number, string[]> = {
  1: ["/", "/basket", "/boxes", "/details"],
  2: ["/", "/basket", "/boxes", "/details"],
  3: ["/", "/basket", "/boxes", "/details", "/thanks"],
  4: ["/", "/basket", "/boxes", "/delivery"],
  5: ["/", "/basket", "/boxes", "/delivery", "/details"],
  6: ["/", "/basket", "/boxes", "/delivery", "/details"],
  7: ["/", "/basket", "/boxes", "/delivery", "/details"],
  8: ["/", "/basket", "/boxes", "/details"],
  9: ["/", "/basket", "/boxes", "/details", "/thanks"],
  10: ["/", "/basket", "/boxes", "/delivery", "/details"],
  11: ["/", "/basket", "/boxes", "/details"],
  12: ["/", "/basket", "/boxes", "/details"],
  13: ["/", "/basket", "/boxes", "/details", "/thanks"],
  14: ["/", "/basket", "/boxes", "/delivery"],
  15: ["/", "/basket", "/boxes", "/details"],
  16: ["/", "/basket", "/boxes", "/delivery", "/details"],
  17: ["/", "/basket", "/boxes", "/delivery", "/details"],
  18: ["/", "/basket", "/boxes", "/details"],
  19: ["/", "/basket", "/boxes", "/details", "/thanks"],
  20: ["/", "/basket", "/boxes", "/delivery", "/details"],
  21: ["/", "/basket", "/boxes", "/details"],
  22: ["/", "/basket", "/boxes", "/details"],
  23: ["/", "/basket", "/boxes", "/details", "/thanks"],
  24: ["/", "/basket", "/boxes", "/delivery"],
  25: ["/", "/basket", "/boxes", "/details", "/thanks"],
};
