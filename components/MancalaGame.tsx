import React, { useState, useEffect, useMemo } from "react";

const PITS_PER_PLAYER = 6;
const STONES_PER_PIT = 4;
const TOTAL_PITS = PITS_PER_PLAYER * 2 + 2; // 14 (12 pits + 2 mancalas)
type Player = 1 | 2;
type State = { board: number[]; currentPlayer: Player };
type Stats = { p1_wins: number; p2_wins: number; ties: number };

function initBoard(): number[] {
  const board = Array(TOTAL_PITS).fill(STONES_PER_PIT);
  board[PITS_PER_PLAYER] = 0;
  board[TOTAL_PITS - 1] = 0;
  return board;
}
function getPitRange(player: Player) {
  if (player === 1) return [0, PITS_PER_PLAYER - 1];
  return [PITS_PER_PLAYER + 1, TOTAL_PITS - 2];
}
function getMancalaIdx(player: Player) {
  return player === 1 ? PITS_PER_PLAYER : TOTAL_PITS - 1;
}
function isValidMove(board: number[], pit: number, player: Player) {
  const [start, end] = getPitRange(player);
  return pit >= start && pit <= end && board[pit] > 0;
}
function isGameOver(board: number[]) {
  const p1Empty = board.slice(0, PITS_PER_PLAYER).every((v) => v === 0);
  const p2Empty = board.slice(PITS_PER_PLAYER + 1, TOTAL_PITS - 1).every((v) => v === 0);
  return p1Empty || p2Empty;
}
function sweepRemainingStones(board: number[]): number[] {
  const newBoard = [...board];
  const p1Mancala = getMancalaIdx(1);
  for (let i = 0; i < PITS_PER_PLAYER; i++) {
    newBoard[p1Mancala] += newBoard[i];
    newBoard[i] = 0;
  }
  const p2Mancala = getMancalaIdx(2);
  for (let i = PITS_PER_PLAYER + 1; i < TOTAL_PITS - 1; i++) {
    newBoard[p2Mancala] += newBoard[i];
    newBoard[i] = 0;
  }
  return newBoard;
}
function getWinner(board: number[]): Player | 0 {
  const p1 = board[getMancalaIdx(1)];
  const p2 = board[getMancalaIdx(2)];
  if (p1 > p2) return 1;
  if (p2 > p1) return 2;
  return 0;
}
function getValidMoves(state: State): number[] {
  const [start, end] = getPitRange(state.currentPlayer);
  const res: number[] = [];
  for (let i = start; i <= end; i++) if (state.board[i] > 0) res.push(i);
  return res;
}
function applyMove(state: State, pitIdx: number): {
  board: number[];
  nextPlayer: Player;
} {
  const board = [...state.board];
  let stones = board[pitIdx];
  board[pitIdx] = 0;
  let idx = pitIdx;
  while (stones > 0) {
    idx = (idx + 1) % TOTAL_PITS;
    if (
      (state.currentPlayer === 1 && idx === TOTAL_PITS - 1) ||
      (state.currentPlayer === 2 && idx === PITS_PER_PLAYER)
    ) {
      idx = (idx + 1) % TOTAL_PITS;
    }
    board[idx] += 1;
    stones -= 1;
  }
  const [start, end] = getPitRange(state.currentPlayer);
  const landedOnOwnSide = idx >= start && idx <= end;
  const nowHasOne = board[idx] === 1;
  if (landedOnOwnSide && nowHasOne) {
    const oppIdx = TOTAL_PITS - 2 - idx;
    if (board[oppIdx] > 0) {
      const mancalaIdx = getMancalaIdx(state.currentPlayer);
      board[mancalaIdx] += board[oppIdx] + board[idx];
      board[oppIdx] = 0;
      board[idx] = 0;
    }
  }
  const landedInOwnMancala = idx === getMancalaIdx(state.currentPlayer);
  const nextPlayer: Player = landedInOwnMancala ? state.currentPlayer : (state.currentPlayer === 1 ? 2 : 1);
  return { board, nextPlayer };
}
function storeDifference(board: number[]): number {
  return board[getMancalaIdx(1)] - board[getMancalaIdx(2)];
}
class MancalaAI {
  constructor(public depth: number) {}
  bestMove(state: State): number | null {
    if (isGameOver(state.board)) return null;
    const maximizing = state.currentPlayer === 1;
    let bestMove: number | null = null;
    let best = maximizing ? -Infinity : Infinity;
    for (const pit of getValidMoves(state)) {
      const { board, nextPlayer } = applyMove(state, pit);
      const score = this.alphaBeta(
        { board, currentPlayer: nextPlayer }, this.depth - 1,
        maximizing ? best : -Infinity, maximizing ? Infinity : best
      );
      if (maximizing ? score > best : score < best) {
        best = score;
        bestMove = pit;
      }
    }
    return bestMove;
  }
  private alphaBeta(state: State, depth: number, alpha: number, beta: number): number {
    if (isGameOver(state.board)) return storeDifference(sweepRemainingStones(state.board));
    if (depth === 0) return storeDifference(state.board);

    const maximizing = state.currentPlayer === 1;
    let best = maximizing ? -Infinity : Infinity;
    for (const pit of getValidMoves(state)) {
      const { board, nextPlayer } = applyMove(state, pit);
      const score = this.alphaBeta({ board, currentPlayer: nextPlayer }, depth - 1, alpha, beta);
      if (maximizing) {
        best = Math.max(best, score);
        alpha = Math.max(best, alpha);
      } else {
        best = Math.min(best, score);
        beta = Math.min(best, beta);
      }
      if (alpha >= beta) break;
    }
    return best;
  }
}

export default function MancalaGame() {
  const [board, setBoard] = useState<number[]>(initBoard());
  const [currentPlayer, setCurrentPlayer] = useState<Player>(1);
  const [gameOver, setGameOver] = useState(false);
  const [winner, setWinner] = useState<Player | 0>(0);
  const [vsAI, setVsAI] = useState(true);
  const aiDepth = 8; // Fixed depth
  const ai = useMemo(() => new MancalaAI(aiDepth), [aiDepth]);
  const [suggestedPit, setSuggestedPit] = useState<number | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);

  // Fetch stats from Supabase on mount and after update
  async function fetchStats() {
    setStatsLoading(true);
    setStatsError(null);
    try {
      const res = await fetch('/api/mancala-stats');
      if (!res.ok) throw new Error('Failed to fetch stats');
      const data = await res.json();
      setStats(data);
    } catch (err: any) {
      setStatsError(err.message || 'Error fetching stats');
    } finally {
      setStatsLoading(false);
    }
  }
  useEffect(() => {
    fetchStats();
  }, []);

  async function commitMove(pitIdx: number) {
    if (gameOver) return;
    if (!isValidMove(board, pitIdx, currentPlayer)) return;
    const res = applyMove({ board, currentPlayer }, pitIdx);
    let nextBoard = res.board;
    let nextPlayer = res.nextPlayer;
    if (isGameOver(nextBoard)) {
      nextBoard = sweepRemainingStones(nextBoard);
      setBoard(nextBoard);
      setGameOver(true);
      setWinner(getWinner(nextBoard));
      setSuggestedPit(null);
      // Update Supabase stats
      try {
        const saved = await fetch('/api/mancala-stats', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ winner: getWinner(nextBoard) })
        });
        if (!saved.ok) throw new Error();
        fetchStats(); // Refresh stats after update
      } catch {
        setStatsError('Game finished. The win tracker could not save this result.');
      }
      return;
    }
    setBoard(nextBoard);
    setCurrentPlayer(nextPlayer);
    setSuggestedPit(null);
  }
  function handlePitClick(pitIdx: number) {
    if (vsAI && currentPlayer !== 1) return;
    commitMove(pitIdx);
  }
  function restart() {
    const fresh = initBoard();
    setBoard(fresh);
    setCurrentPlayer(1);
    setGameOver(false);
    setWinner(0);
    setSuggestedPit(null);
  }
  function suggest() {
    if (gameOver) return;
    const move = ai.bestMove({ board, currentPlayer });
    setSuggestedPit(move ?? null);
  }
  useEffect(() => {
    if (!vsAI || gameOver || currentPlayer !== 2) return;
    const move = ai.bestMove({ board, currentPlayer });
    if (move == null) return;
    const t = setTimeout(() => {
      commitMove(move);
    }, 250);
    return () => clearTimeout(t);
  }, [vsAI, gameOver, currentPlayer, board, ai]);

  return (
    <div className="w-full flex flex-col items-center justify-center bg-background py-4">
      <div className="flex w-full flex-col items-center justify-center gap-3 xl:flex-row xl:gap-6">
        {/* Left: Play vs AI toggle */}
        <div className="flex flex-col items-center justify-center min-w-[160px]">
          <label className="flex min-h-11 items-center gap-3 text-lg font-semibold select-none">
            <input
              type="checkbox"
              checked={vsAI}
              onChange={e => setVsAI(e.target.checked)}
              className="w-6 h-6 accent-yellow-500 border-2 border-[#7c5a36] rounded focus:ring-2 focus:ring-yellow-400"
            />
            Play vs AI
          </label>
        </div>
        {/* Center: Board */}
        <div className="bg-[#e7cba9] rounded-2xl shadow-lg p-1 sm:p-3 flex flex-col sm:flex-row items-center gap-2 border-2 border-[#b48457]">
          {/* Left Mancala */}
          <MancalaPit player={1} stones={board[PITS_PER_PLAYER]} />
          {/* Main pits */}
          <div className="flex flex-col gap-2">
            {/* Top row (Player 2 pits) */}
            <div className="flex flex-row justify-center gap-0.5 sm:gap-2">
              {Array.from({ length: PITS_PER_PLAYER }, (_, i) => PITS_PER_PLAYER + 1 + i)
                .map((pitIndex) => (
                  <Pit
                    key={pitIndex}
                    stones={board[pitIndex]}
                    pitIndex={pitIndex}
                    suggested={suggestedPit === pitIndex}
                    onClick={() => handlePitClick(pitIndex)}
                    clickable={!vsAI && !gameOver && currentPlayer === 2 && isValidMove(board, pitIndex, 2)}
                  />
                ))}
            </div>
            {/* Bottom row (Player 1 pits) */}
            <div className="flex flex-row justify-center gap-0.5 sm:gap-2">
              {Array.from({ length: PITS_PER_PLAYER }, (_, i) => PITS_PER_PLAYER - 1 - i).map((pitIndex) => (
                <Pit
                  key={pitIndex}
                  stones={board[pitIndex]}
                  pitIndex={pitIndex}
                  suggested={suggestedPit === pitIndex}
                  onClick={() => handlePitClick(pitIndex)}
                  clickable={!gameOver && currentPlayer === 1 && isValidMove(board, pitIndex, 1)}
                />
              ))}
            </div>
          </div>
          {/* Right Mancala */}
          <MancalaPit player={2} stones={board[TOTAL_PITS - 1]} />
        </div>
        {/* Right: Win tracker */}
        <div className="flex flex-col items-center justify-center min-w-[180px]">
          <div className="bg-[#f5e6d6] rounded-xl shadow-md px-6 py-4 text-center">
            <div className="text-lg font-bold text-[#7c5a36] mb-2">Win Tracker</div>
            {statsLoading ? (
              <div className="text-base text-[#7c5a36]">Loading...</div>
            ) : statsError ? (
              <div className="text-base text-red-600">{statsError}</div>
            ) : stats ? (
              <>
                <div className="text-base text-[#7c5a36] font-semibold">P1 Wins: <span className="text-green-700 font-bold">{stats.p1_wins}</span></div>
                <div className="text-base text-[#7c5a36] font-semibold">P2 Wins: <span className="text-blue-700 font-bold">{stats.p2_wins}</span></div>
                <div className="text-base text-[#7c5a36] font-semibold">Ties: <span className="text-gray-700 font-bold">{stats.ties}</span></div>
              </>
            ) : null}
          </div>
        </div>
      </div>
      {/* Buttons below the board */}
      <div className="flex flex-wrap justify-center gap-2 mt-4">
        <button className="btn bg-[#7c5a36] text-white px-4 py-3 rounded text-lg font-bold shadow hover:bg-[#a67c52] transition" onClick={restart}>Restart</button>
        <button className="btn bg-yellow-500 text-white px-4 py-3 rounded text-lg font-bold shadow hover:bg-yellow-600 transition" onClick={suggest}>Suggest Move</button>
      </div>
      <div className="mt-4 text-lg font-bold text-foreground text-center">
        {gameOver ? (
          <span>
            {winner === 0 ? "It's a tie!" : `Player ${winner} wins!`}
          </span>
        ) : (
          <span>
            Current Player: {currentPlayer}
          </span>
        )}
      </div>
    </div>
  );
}

function Pit({ stones, pitIndex, suggested = false, onClick, clickable = false }: {
  stones: number;
  pitIndex: number;
  suggested?: boolean;
  onClick?: () => void;
  clickable?: boolean;
}) {
  return (
    <button
      className={`relative flex items-center justify-center size-11 sm:size-14 shrink-0 rounded-full shadow-md transition-transform
        ${clickable ? 'hover:scale-105 cursor-pointer' : 'cursor-default opacity-70'}
        ${suggested ? 'ring-4 ring-yellow-400 ring-offset-2' : ''}
      `}
      aria-label={`Player ${pitIndex < PITS_PER_PLAYER ? 1 : 2}, pit ${(pitIndex % (PITS_PER_PLAYER + 1)) + 1}, ${stones} stones${suggested ? ', suggested' : ''}`}
      onClick={onClick}
      disabled={!clickable}
      type="button"
      style={{ background: '#7c5a36' }}
    >
      <div className="absolute inset-0 flex flex-wrap content-center justify-center items-center overflow-hidden rounded-full">
        {Array.from({ length: stones }).map((_, i) => (
          <span key={i} className="size-2 sm:size-3 rounded-full bg-[#f5f3ee] shadow-sm m-0.5" style={{ boxShadow: '2px 2px 6px 0px #bfa77a' }} />
        ))}
      </div>
    </button>
  );
}

function MancalaPit({ player, stones }: { player: Player; stones: number }) {
  return (
    <div className="rounded-xl bg-[#7c5a36] px-3 py-1 text-center text-sm font-semibold text-white sm:flex sm:min-h-32 sm:flex-col sm:justify-center">
      <span>P{player} store </span><span>{stones}</span>
    </div>
  );
}
