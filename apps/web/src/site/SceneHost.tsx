'use client';
import { useEffect, useRef, useState } from 'react';
import { on, type Business } from '@bookme/contracts';
import { formatTime, type Lang } from '@bookme/i18n';
import type { SalonScene } from '../scene/index.ts';
import { stationOf } from './events.ts';
import {
  afterLoad,
  hasWebGL,
  minutesIn,
  report,
  sceneAllowed,
  startScene,
} from './scene-loader.ts';

type Mode = 'still' | 'loading' | 'live';

/**
 * The salon behind the booking card. A still image of the chosen station shows at once; three.js
 * follows after the page has loaded, unless motion is reduced, data is saved or WebGL is missing.
 */
export function SceneHost({
  business,
  lang,
  label,
}: {
  business: Business | null;
  lang: Lang;
  label: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const timeLabel = useRef<HTMLSpanElement>(null);
  const [mode, setMode] = useState<Mode>('still');
  const [station, setStation] = useState(0);
  const [time, setTime] = useState<string | null>(null);

  // Follow the calendar: the station of the service, and the hour.
  useEffect(() => {
    if (!business) return;
    const stop = new AbortController();
    on(
      'bookme:choice-changed',
      (choice) => {
        setStation(stationOf(business.services, choice.service.id));
        setTime(choice.startsAt ? formatTime(choice.startsAt, business.timeZone, lang) : null);
      },
      { business: business.slug, signal: stop.signal, replay: true },
    );
    return () => stop.abort();
  }, [business, lang]);

  // The scene itself.
  useEffect(() => {
    const element = canvas.current;
    const container = host.current;
    if (!business || !element || !container || !sceneAllowed()) return;
    let scene: SalonScene | null = null;
    let cancelled = false;
    let focused = 0;
    const stop = new AbortController();
    const signal = stop.signal;

    const fallBack = (error: unknown, context: string): void => {
      report(error, context);
      scene?.dispose();
      scene = null;
      stop.abort();
      setMode('still');
    };

    const begin = async (): Promise<void> => {
      await afterLoad();
      if (cancelled) return;
      if (!hasWebGL()) {
        report(new Error('WebGL is not available'), 'scene-webgl');
        return;
      }
      setMode('loading');
      try {
        scene = await startScene(element, {
          view: 'salon',
          inset: () => {
            const card = document.getElementById('booking');
            if (!card || matchMedia('(max-width: 900px)').matches) return 0;
            return card.getBoundingClientRect().right - container.getBoundingClientRect().left;
          },
          onFrame: (stations) => {
            const point = stations[focused];
            const tag = timeLabel.current;
            if (point && tag) tag.style.transform = `translate(${point.x}px, ${point.y}px)`;
          },
        });
      } catch (error) {
        fallBack(error, 'scene-start');
        return;
      }
      if (cancelled) {
        scene.dispose();
        return;
      }
      const live = scene;
      element.addEventListener(
        'webglcontextlost',
        (event) => {
          event.preventDefault();
          fallBack(new Error('WebGL context lost'), 'scene-context-lost');
        },
        { signal },
      );
      on(
        'bookme:choice-changed',
        (choice) => {
          focused = stationOf(business.services, choice.service.id);
          live.focus(focused);
          if (choice.startsAt) live.setTime(minutesIn(choice.startsAt, business.timeZone));
        },
        { business: business.slug, signal, replay: true },
      );
      on('bookme:booking-created', () => live.celebrate(), { business: business.slug, signal });
      container.addEventListener(
        'pointermove',
        (event) => {
          const rect = element.getBoundingClientRect();
          live.pointer(event.clientX - rect.left, event.clientY - rect.top);
        },
        { signal },
      );
      container.addEventListener('pointerleave', () => live.pointerLeft(), { signal });
      container.addEventListener('click', () => live.spin(), { signal });
      requestAnimationFrame(() => setMode('live'));
    };
    void begin();

    return () => {
      cancelled = true;
      stop.abort();
      scene?.dispose();
      scene = null;
    };
  }, [business]);

  return (
    <div className="scene" role="img" aria-label={label} data-mode={mode} ref={host}>
      <img
        className="scene-still"
        src={`/salon/station-${station + 1}.webp`}
        alt=""
        width={1600}
        height={724}
        fetchPriority="high"
        decoding="async"
      />
      <canvas className="scene-canvas" ref={canvas} aria-hidden="true" />
      <span className="scene-time" aria-hidden="true" hidden={!time}>
        <span ref={timeLabel} className="scene-time-anchor">
          <span className="scene-time-pill">{time}</span>
        </span>
      </span>
    </div>
  );
}
