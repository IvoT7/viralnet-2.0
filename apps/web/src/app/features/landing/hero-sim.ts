import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  output,
  viewChild,
} from '@angular/core';
import { prefersReducedMotion, STATE_COLORS } from '../../core/theme';

type AgentState = 0 | 1 | 2 | 3; // S, E, I, R

interface Agent {
  x: number;
  y: number;
  vx: number;
  vy: number;
  state: AgentState;
  timer: number;
}

export interface HeroCounts {
  S: number;
  E: number;
  I: number;
  R: number;
}

const COLORS = [STATE_COLORS.S, STATE_COLORS.E, STATE_COLORS.I, STATE_COLORS.R];
const INFECTION_RADIUS = 34;
const EXPOSED_SECONDS = 1.6;
const INFECTIOUS_SECONDS = 5.5;
const IMMUNE_SECONDS = 22;

/**
 * Agent-based mini epidemic drawn on a canvas: every dot is a person.
 * Red dots infect nearby blue ones, then recover (green) and later lose immunity,
 * so the outbreak keeps going forever behind the hero text.
 */
@Component({
  selector: 'vn-hero-sim',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas aria-hidden="true"></canvas>`,
  styles: `
    :host { position: absolute; inset: 0; display: block; }
    canvas { width: 100%; height: 100%; display: block; }
  `,
})
export class HeroSim {
  readonly counts = output<HeroCounts>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private agents: Agent[] = [];
  private width = 0;
  private height = 0;
  private dpr = 1;
  private frame = 0;
  private visible = true;
  private lastTime = 0;
  private lastEmit = 0;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const canvas = this.canvas().nativeElement;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        this.dpr = Math.min(2, window.devicePixelRatio || 1);
        this.width = rect.width;
        this.height = rect.height;
        canvas.width = Math.round(rect.width * this.dpr);
        canvas.height = Math.round(rect.height * this.dpr);
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        if (this.agents.length === 0) this.populate();
      };
      resize();
      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(canvas);

      const visibility = new IntersectionObserver((entries) => {
        this.visible = entries.some((e) => e.isIntersecting);
      });
      visibility.observe(canvas);

      const reduced = prefersReducedMotion();
      const loop = (now: number) => {
        const dt = Math.min(0.05, (now - (this.lastTime || now)) / 1000);
        this.lastTime = now;
        if (this.visible && !document.hidden) {
          if (!reduced) this.step(dt);
          this.draw(ctx);
          if (now - this.lastEmit > 300) {
            this.lastEmit = now;
            this.emitCounts();
          }
        }
        this.frame = requestAnimationFrame(loop);
      };
      if (reduced) {
        for (let i = 0; i < 400; i++) this.step(0.03);
      }
      this.frame = requestAnimationFrame(loop);

      destroyRef.onDestroy(() => {
        cancelAnimationFrame(this.frame);
        resizeObserver.disconnect();
        visibility.disconnect();
      });
    });
  }

  private populate(): void {
    const count = Math.round(Math.min(340, Math.max(120, (this.width * this.height) / 4200)));
    this.agents = Array.from({ length: count }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 14 + Math.random() * 22;
      return {
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        state: 0,
        timer: 0,
      };
    });
    for (let i = 0; i < 6; i++) this.agents[i].state = 2;
  }

  private step(dt: number): void {
    const { width: w, height: h } = this;
    const infectious: Agent[] = [];
    for (const a of this.agents) {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      if (a.x < 0 || a.x > w) a.vx *= -1;
      if (a.y < 0 || a.y > h) a.vy *= -1;
      a.x = Math.max(0, Math.min(w, a.x));
      a.y = Math.max(0, Math.min(h, a.y));
      a.timer += dt;
      if (a.state === 1 && a.timer > EXPOSED_SECONDS) {
        a.state = 2;
        a.timer = 0;
      } else if (a.state === 2 && a.timer > INFECTIOUS_SECONDS) {
        a.state = 3;
        a.timer = 0;
      } else if (a.state === 3 && a.timer > IMMUNE_SECONDS) {
        a.state = 0;
        a.timer = 0;
      }
      if (a.state === 2) infectious.push(a);
    }

    const r2 = INFECTION_RADIUS * INFECTION_RADIUS;
    for (const sick of infectious) {
      for (const a of this.agents) {
        if (a.state !== 0) continue;
        const dx = a.x - sick.x;
        const dy = a.y - sick.y;
        if (dx * dx + dy * dy < r2 && Math.random() < 0.9 * dt) {
          a.state = 1;
          a.timer = 0;
        }
      }
    }

    // Keep the story going: if the outbreak dies out, a new case arrives.
    if (infectious.length === 0 && !this.agents.some((a) => a.state === 1)) {
      const s = this.agents.find((a) => a.state === 0);
      if (s) {
        s.state = 2;
        s.timer = 0;
      }
    }
  }

  private draw(ctx: CanvasRenderingContext2D): void {
    ctx.clearRect(0, 0, this.width, this.height);
    const r2 = INFECTION_RADIUS * INFECTION_RADIUS * 1.6;

    // Transmission links: thin red lines between infectious and nearby people.
    ctx.lineWidth = 1;
    for (const sick of this.agents) {
      if (sick.state !== 2) continue;
      for (const a of this.agents) {
        if (a === sick || a.state === 3) continue;
        const dx = a.x - sick.x;
        const dy = a.y - sick.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < r2) {
          ctx.strokeStyle = `rgba(255, 61, 90, ${0.32 * (1 - d2 / r2)})`;
          ctx.beginPath();
          ctx.moveTo(sick.x, sick.y);
          ctx.lineTo(a.x, a.y);
          ctx.stroke();
        }
      }
    }

    for (const a of this.agents) {
      if (a.state === 2) {
        ctx.fillStyle = 'rgba(255, 61, 90, 0.12)';
        ctx.beginPath();
        ctx.arc(a.x, a.y, 9 + Math.sin(a.timer * 6) * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = COLORS[a.state];
      ctx.globalAlpha = a.state === 3 ? 0.55 : a.state === 0 ? 0.75 : 1;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.state === 2 ? 3.2 : 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  private emitCounts(): void {
    const c: HeroCounts = { S: 0, E: 0, I: 0, R: 0 };
    for (const a of this.agents) {
      if (a.state === 0) c.S++;
      else if (a.state === 1) c.E++;
      else if (a.state === 2) c.I++;
      else c.R++;
    }
    this.counts.emit(c);
  }
}
