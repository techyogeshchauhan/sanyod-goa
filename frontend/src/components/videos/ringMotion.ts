import { frontOf, paceAt, placeOf, swayAt } from './ring';

/** How firmly the ring settles on a card: about a second for one step. */
const PULL = 4.5;
/** Seconds in which it picks up speed. */
const GENTLE = 0.6;

/** Slower than 30 pictures a second, and after so many seconds of it the room gives up its lotus and sparks. */
const SLOW_FRAME = 0.034;
const PATIENCE = 2.5;

const deg = (n: number) => `${n.toFixed(3)}deg`;

/**
 * Moves the ring, picture by picture. It writes straight to the elements: nothing but `transform` and `opacity`
 * changes, which the graphics chip does alone. React only hears which card is in front.
 */
export class RingMotion {
  /** Steps per second. */
  private speed = 0;
  /** The card that the ring is going to or resting on; null while it turns by itself. */
  private goal: number | null;
  /** What React knows. */
  private told: number;
  private turning = false;
  private swaying = false;
  private sway = { seconds: 0, pace: 0 };
  private frame = 0;
  private last = 0;
  /** Seconds of slow pictures, less those of fast ones. */
  private slow = 0;
  private readonly parts;

  constructor(
    private readonly stage: HTMLElement,
    private readonly count: number,
    private at: number,
    private readonly onTurn: (turn: number) => void,
  ) {
    this.goal = this.told = at;
    const part = (name: string, of: Element = stage) => of.querySelector<HTMLElement>(name)!;
    this.parts = {
      scene: part('.ring-scene'),
      floor: part('.ring-floor'),
      lamp: part('.ring-lamp'),
      cards: [...stage.querySelectorAll<HTMLElement>('.ring-card')].map((card) => ({ card, shade: part('.ring-shade', card), light: part('.ring-light', card) })),
    };
    this.draw();
  }

  /** turning: by itself. swaying: also while it rests for a moment; false = everything stands still. */
  run(turning: boolean, swaying: boolean) {
    if (this.turning && !turning && this.goal === null) this.goal = Math.round(this.at);
    if (turning) this.goal = null;
    this.turning = turning;
    this.swaying = swaying;
    this.wake();
  }

  goTo(turn: number, atOnce: boolean) {
    this.goal = turn;
    this.tell(turn);
    if (atOnce) {
      this.at = turn;
      this.speed = 0;
      this.draw();
    }
    this.wake();
  }

  /** Under the finger. */
  hold(turn: number) {
    this.goal = this.at = turn;
    this.speed = 0;
    this.tell(Math.round(turn));
    this.draw();
  }

  get position() {
    return this.at;
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private tell(turn: number) {
    if (turn !== this.told) this.onTurn((this.told = turn));
  }

  private wake() {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.step);
  }

  private step = (now: number) => {
    const passed = (now - this.last) / 1000;
    const time = Math.min(0.05, Math.max(0, passed));
    this.last = now;
    this.watchPace(passed);
    const gently = 1 - Math.exp(-time / GENTLE);
    this.sway.pace += ((this.swaying ? 1 : 0) - this.sway.pace) * gently;
    this.sway.seconds += time * this.sway.pace;

    if (this.goal === null) {
      this.speed += (paceAt(this.at) - this.speed) * gently;
      this.at += this.speed * time;
      this.tell(Math.round(this.at));
    } else {
      // A spring without bouncing, exact for any length of a frame.
      const off = this.at - this.goal;
      const push = (this.speed + PULL * off) * time;
      const fade = Math.exp(-PULL * time);
      this.at = this.goal + (off + push) * fade;
      this.speed = (this.speed - PULL * push) * fade;
      if (Math.abs(this.at - this.goal) < 0.0004 && Math.abs(this.speed) < 0.002) {
        this.at = this.goal;
        this.speed = 0;
      }
    }
    this.draw();
    const still = this.goal === this.at && !this.swaying && this.sway.pace < 0.004;
    this.frame = still ? 0 : requestAnimationFrame(this.step);
  };

  /** Without a graphics chip the large lotus takes most of the time. The turning matters more. */
  private watchPace(passed: number) {
    // A longer gap is a tab in the background, not a slow computer.
    if (passed > 0.3) return;
    this.slow = Math.max(0, this.slow + (passed > SLOW_FRAME ? passed : -passed));
    if (this.slow > PATIENCE) this.stage.classList.add('is-slow');
  }

  private draw() {
    const { tilt, roll } = swayAt(this.sway.seconds);
    const { scene, floor, lamp, cards } = this.parts;
    scene.style.transform = `rotateZ(${deg(roll)}) rotateX(calc(var(--tilt) * -1 - ${deg(tilt)})) translateZ(calc(var(--radius) * -1))`;
    floor.style.transform = `translateY(calc(var(--high) / 2 + 12px)) rotateY(${deg((-360 / this.count) * this.at)}) rotateX(90deg)`;

    const upright = `rotateX(calc(var(--tilt) + ${deg(tilt)})) rotateZ(${deg(-roll)})`;
    const front = frontOf(Math.round(this.at), this.count);
    cards.forEach(({ card, shade, light }, i) => {
      const place = placeOf(i, this.at, this.count);
      const stand = `rotateY(${deg(place.angle)}) translateZ(var(--radius)) rotateY(${deg(place.facing - place.angle)}) ${upright}`;
      card.style.transform = `${stand} scale(${place.scale.toFixed(4)})`;
      shade.style.opacity = place.shade.toFixed(3);
      light.style.opacity = place.light.toFixed(3);
      light.style.visibility = place.light > 0 ? 'visible' : 'hidden';
      if (i !== front) return;
      // The glow goes with the card in front, just behind it, and is out before the next one takes over.
      lamp.style.transform = `${stand} translateZ(-3px) scale(${place.scale.toFixed(4)})`;
      lamp.style.opacity = place.glow.toFixed(3);
    });
  }
}
