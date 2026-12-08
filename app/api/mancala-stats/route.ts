import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
  }
  // Fetch the stats (assuming a single row)
  const { data, error } = await supabase
    .from('mancala_stats')
    .select('*')
    .order('id')
    .limit(1)
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
  }
  const body = await req.json().catch(() => null);
  const winner = body?.winner;
  if (winner !== 0 && winner !== 1 && winner !== 2) {
    return NextResponse.json({ error: 'Expected winner 0, 1 or 2' }, { status: 400 });
  }
  const column = winner === 1 ? 'p1_wins' : winner === 2 ? 'p2_wins' : 'ties';
  // Concurrent games can finish with the same winner. Only increment if the
  // observed value still matches; a zero-row update is safe to retry.
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await supabase.from('mancala_stats')
      .select('id, p1_wins, p2_wins, ties').order('id').limit(1).single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const previous = data[column];
    const update = supabase.from('mancala_stats')
      .update({ [column]: (previous ?? 0) + 1 }).eq('id', data.id);
    const matched = previous == null ? update.is(column, null) : update.eq(column, previous);
    const result = await matched.select('id');
    if (result.error) return NextResponse.json({ error: result.error.message }, { status: 500 });
    if (result.data?.length) return NextResponse.json({ success: true });
  }
  return NextResponse.json({ error: 'Stats changed concurrently. Try again.' }, { status: 409 });
}
