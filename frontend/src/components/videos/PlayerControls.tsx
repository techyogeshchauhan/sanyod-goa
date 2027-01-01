import { useCallback, useEffect, useState, type CSSProperties, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { clock } from '@/utils/format';
import type { PlayerStatus } from './useYouTubePlayer';
import type { YouTubePlayer } from './youtube';

const RATES = [0.75, 1, 1.25, 1.5, 2];
const JUMP = 10;

interface Props {
  player: RefObject<YouTubePlayer>;
  ready: boolean;
  status: PlayerStatus;
  videoId: string;
  /** Length as the site knows it, until the player tells it. */
  durationSec: number | null;
  filled?: boolean;
  /** Without it there is no button for the full screen. */
  onFill?: () => void;
  /** For a Short: only play, place and sound. */
  short?: boolean;
  /** Where the keys work: the whole dialog. */
  keys: RefObject<HTMLElement>;
}

/** Our own control bar. It is under the video, never on it: YouTube does not allow anything over its player. */
export function PlayerControls({ player, ready, status, videoId, durationSec, filled, onFill, short, keys }: Props) {
  const { t } = useTranslation('videos');
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(durationSec ?? 0);
  const [loaded, setLoaded] = useState(0);
  const [volume, setVolume] = useState(100);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const playing = status === 'playing';
  const usable = ready && status !== 'gone' && status !== 'failed';

  const read = useCallback(() => {
    const p = player.current;
    if (!p) return;
    setTime(p.getCurrentTime() || 0);
    setLength((old) => p.getDuration() || old);
    setLoaded(p.getVideoLoadedFraction() || 0);
  }, [player]);

  useEffect(() => {
    if (!ready) return;
    read();
    if (!playing) return;
    const timer = window.setInterval(read, 250);
    return () => window.clearInterval(timer);
  }, [ready, playing, read]);

  // The next video plays in the same player: its sound and speed stay as chosen, the time starts again.
  const loading = status === 'loading';
  useEffect(() => {
    if (!loading) return;
    setTime(0);
    setLength(durationSec ?? 0);
    setLoaded(0);
  }, [videoId, durationSec, loading]);
  useEffect(() => {
    if (playing) player.current?.setPlaybackRate(rate);
  }, [player, playing, videoId, rate]);

  const toggle = useCallback(() => {
    if (playing) player.current?.pauseVideo();
    else player.current?.playVideo();
  }, [player, playing]);

  const seek = useCallback(
    (to: number, settled = true) => {
      const at = Math.max(0, Math.min(length, to));
      setTime(at);
      player.current?.seekTo(at, settled);
    },
    [player, length],
  );

  const toggleMuted = useCallback(() => {
    if (muted) player.current?.unMute();
    else player.current?.mute();
    setMuted(!muted);
  }, [player, muted]);

  useEffect(() => {
    const area = keys.current;
    if (!area || !usable) return;
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const on = e.target as HTMLElement;
      // Sliders, lists and buttons keep their own keys.
      const arrows = on.matches('input, select');
      const space = on.matches('input, select, button, a');
      const key = e.key.toLowerCase();
      if (key === 'k' || (key === ' ' && !space)) toggle();
      else if (key === 'arrowleft' && !arrows) seek(time - JUMP);
      else if (key === 'arrowright' && !arrows) seek(time + JUMP);
      else if (key === 'm') toggleMuted();
      else if (key === 'f' && onFill) onFill();
      else return;
      e.preventDefault();
    }
    area.addEventListener('keydown', onKey);
    return () => area.removeEventListener('keydown', onKey);
  }, [keys, usable, toggle, seek, time, toggleMuted, onFill]);

  const share = (part: number) => `${length ? Math.min(100, (part / length) * 100) : 0}%`;
  return (
    <div className="player-bar">
      <input
        type="range"
        className="player-seek"
        min={0}
        max={Math.max(1, Math.floor(length))}
        value={Math.floor(time)}
        disabled={!usable}
        aria-label={t('player.seek')}
        aria-valuetext={t('player.position', { time: clock(time), length: clock(length) })}
        style={{ '--played': share(time), '--loaded': `${loaded * 100}%` } as CSSProperties}
        onChange={(e) => seek(Number(e.target.value), false)}
        onPointerUp={(e) => seek(Number(e.currentTarget.value))}
        onKeyUp={(e) => e.key !== 'Tab' && seek(Number(e.currentTarget.value))}
      />
      <div className="player-buttons">
        <button type="button" className="player-toggle" disabled={!usable} aria-label={t(playing ? 'player.pause' : 'player.play')} onClick={toggle}>
          <i className={playing ? 'fas fa-pause' : 'fas fa-play'} aria-hidden="true" />
        </button>
        {!short && (
          <>
            <button type="button" disabled={!usable} aria-label={t('player.back', { count: JUMP })} onClick={() => seek(time - JUMP)}>
              <i className="fas fa-undo" aria-hidden="true" />
              <small aria-hidden="true">{JUMP}</small>
            </button>
            <button type="button" disabled={!usable} aria-label={t('player.forward', { count: JUMP })} onClick={() => seek(time + JUMP)}>
              <i className="fas fa-redo" aria-hidden="true" />
              <small aria-hidden="true">{JUMP}</small>
            </button>
          </>
        )}
        <span className="player-time">
          {clock(time)} <span>/ {clock(length)}</span>
        </span>
        <span className="player-volume">
          <button type="button" disabled={!usable} aria-label={t(muted ? 'player.unmute' : 'player.mute')} onClick={toggleMuted}>
            <i className={muted || volume === 0 ? 'fas fa-volume-mute' : 'fas fa-volume-up'} aria-hidden="true" />
          </button>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={muted ? 0 : volume}
            disabled={!usable}
            aria-label={t('player.volume')}
            style={{ '--played': `${muted ? 0 : volume}%` } as CSSProperties}
            onChange={(e) => {
              const to = Number(e.target.value);
              setVolume(to);
              player.current?.setVolume(to);
              if (muted) toggleMuted();
            }}
          />
        </span>
        {!short && (
          <select
            value={rate}
            disabled={!usable}
            aria-label={t('player.speed')}
            onChange={(e) => {
              const to = Number(e.target.value);
              setRate(to);
              player.current?.setPlaybackRate(to);
            }}
          >
            {RATES.map((r) => (
              <option key={r} value={r}>
                {r}×
              </option>
            ))}
          </select>
        )}
        {onFill && (
          <button type="button" aria-label={t(filled ? 'player.smaller' : 'player.larger')} onClick={onFill}>
            <i className={filled ? 'fas fa-compress' : 'fas fa-expand'} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
