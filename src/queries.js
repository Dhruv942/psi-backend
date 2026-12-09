const markFields = `c.seat_number AS seat_number, c.part_a_marks AS part_a, c.part_b_marks AS part_b, c.paper_2_marks AS paper_2, c.total_marks AS total`;
export async function getCandidate(pool, seat) { const r = await pool.query(`SELECT c.id, ${markFields} FROM candidates c WHERE c.seat_number=$1`, [seat]); return r.rows[0] ?? null; }
export async function getThresholds(pool) { const r = await pool.query("SELECT key,value FROM app_settings WHERE key IN ('part_a_min','part_b_min')"); const values = Object.fromEntries(r.rows.map(x => [x.key, Number(x.value)])); return { partAMin: values.part_a_min ?? 32, partBMin: values.part_b_min ?? 48 }; }
export async function getRegistration(pool, candidateId) { const r = await pool.query('SELECT category,gender FROM candidate_registrations WHERE candidate_id=$1', [candidateId]); return r.rows[0] ?? null; }
export async function registerCandidate(pool, candidateId, category, gender) { const r = await pool.query('INSERT INTO candidate_registrations(candidate_id,category,gender) VALUES ($1,$2,$3) RETURNING category,gender,created_at,updated_at', [candidateId, category, gender]); return r.rows[0]; }

export async function rankFor(pool, candidate, registration) {
  const args = []; const filters = [];
  if (registration?.category) { args.push(registration.category); filters.push(`r.category=$${args.length}`); }
  if (registration?.gender) { args.push(registration.gender); filters.push(`r.gender=$${args.length}`); }
  const scope = filters.length ? `AND ${filters.join(' AND ')}` : '';
  const rankSql = `SELECT COUNT(*) FILTER (WHERE c.total_marks > $${args.length + 1}) + 1 AS rank, COUNT(*) FILTER (WHERE c.total_marks > $${args.length + 1}) AS higher_count, COUNT(*) FILTER (WHERE c.total_marks = $${args.length + 1}) AS equal_count, COUNT(*) AS registered_count, MAX(c.total_marks) AS highest, AVG(c.total_marks) AS average FROM candidates c JOIN candidate_registrations r ON r.candidate_id=c.id WHERE TRUE ${scope}`;
  const rankArgs = [...args, candidate.total];
  const scoped = (await pool.query(rankSql, rankArgs)).rows[0];
  const overall = (await pool.query('SELECT COUNT(*) FILTER (WHERE total_marks > $1)+1 AS rank FROM candidates', [candidate.total])).rows[0];
  return { categoryRank: registration?.category ? Number(scoped.rank) : null, categoryGenderRank: registration?.category && registration?.gender ? Number(scoped.rank) : null, overallRank: Number(overall.rank), higherCount: registration ? Number(scoped.higher_count) : null, equalCount: registration ? Number(scoped.equal_count) : null, registeredCount: registration ? Number(scoped.registered_count) : null, highest: registration && scoped.highest != null ? Number(scoped.highest) : null, average: registration && scoped.average != null ? Number(scoped.average) : null };
}

export async function leaderboard(pool, { category, gender, qualifiedOnly, page, limit, thresholds }) {
  const args = []; const filters = [];
  if (category) { args.push(category); filters.push(`r.category=$${args.length}`); }
  if (gender) { args.push(gender); filters.push(`r.gender=$${args.length}`); }
  if (qualifiedOnly) { args.push(thresholds.partAMin, thresholds.partBMin); filters.push(`c.part_a_marks >= $${args.length - 1} AND c.part_b_marks >= $${args.length}`); }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const count = (await pool.query(`SELECT COUNT(*)::int AS count FROM candidates c LEFT JOIN candidate_registrations r ON r.candidate_id=c.id ${where}`, args)).rows[0].count;
  args.push(limit, (page - 1) * limit);
  const rows = (await pool.query(`SELECT c.part_a_marks AS part_a, c.part_b_marks AS part_b, c.paper_2_marks AS paper_2, c.total_marks AS total, DENSE_RANK() OVER (ORDER BY c.total_marks DESC)::int AS rank, c.seat_number, r.category, r.gender FROM candidates c LEFT JOIN candidate_registrations r ON r.candidate_id=c.id ${where} ORDER BY c.total_marks DESC, c.seat_number LIMIT $${args.length - 1} OFFSET $${args.length}`, args)).rows;
  return { total: count, page, limit, rows: rows.map(x => ({ seatNumber: maskSeat(x.seat_number), partA: x.part_a == null ? null : Number(x.part_a), partB: x.part_b == null ? null : Number(x.part_b), paper2: x.paper_2 == null ? null : Number(x.paper_2), total: Number(x.total), totalMarks: Number(x.total), rank: x.rank, category: x.category, gender: x.gender })) };
}
export const maskSeat = seat => seat.length <= 3 ? '***' : `${'*'.repeat(Math.max(0, seat.length - 3))}${seat.slice(-3)}`;
