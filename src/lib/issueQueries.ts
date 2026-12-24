export const reviewOrder =
  "case review when 'confirmed' then 0 when 'unreproduced' then 2 when 'dismissed' then 3 else 1 end";

export const issueTotals = `
  (select title from issues where run_id = r.id and review is distinct from 'dismissed' order by ${reviewOrder}, rank limit 1) as top,
  (select count(*)::int from issues where run_id = r.id and review is distinct from 'dismissed') as issues`;
