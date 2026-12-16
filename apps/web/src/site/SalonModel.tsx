'use client';
import { useEffect, useRef, useState } from 'react';
import type { Business } from '@bookme/contracts';
import { formatPrice, t, type Lang } from '@bookme/i18n';
import type { SalonScene } from '../scene/index.ts';
import { highlightStation, onHighlight, requestChoice } from './events.ts';
import { modelPins } from './model-pins.ts';
import { afterLoad, hasWebGL, report, sceneAllowed, startScene } from './scene-loader.ts';

type Mode = 'still' | 'loading' | 'live';
const turnStep = 0.5;

/**
 * The salon seen from above, with a pin over every station. Pins are plain buttons: a click puts
 * that service into the card. The model turns by dragging and by two buttons, since not everyone
 * can drag. It starts only when it nears the screen.
 */
export function SalonModel({ business, lang }: { business: Business; lang: Lang }) {
  const stations = business.services.slice(0, 3);
  const label = t(lang, 'page.modelLabel', {
    services: stations.map((s) => s.name[lang].toLowerCase()).join(', '),
  });
  const figure = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pins = useRef<(HTMLLIElement | null)[]>([]);
  const scene = useRef<SalonScene | null>(null);
  const turn = useRef(0);
  const [mode, setMode] = useState<Mode>('still');
  const [active, setActive] = useState(-1);

  // Pins over the still image: where the stations are in it, kept under object-fit: contain.
  useEffect(() => {
    const element = figure.current;
    if (!element || mode === 'live') return;
    const place = (): void => {
      const { width, height } = element.getBoundingClientRect();
      const scale = Math.min(width / modelPins.width, height / modelPins.height);
      const left = (width - modelPins.width * scale) / 2;
      const top = (height - modelPins.height * scale) / 2;
      for (const [i, pin] of modelPins.stations.entries()) {
        const li = pins.current[i];
        if (li)
          li.style.transform = `translate(${left + pin.x * scale}px, ${top + pin.y * scale}px)`;
      }
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(element);
    return () => observer.disconnect();
  }, [mode]);

  useEffect(
    () =>
      onHighlight((station) => {
        setActive(station);
        scene.current?.highlight(station);
      }),
    [],
  );

  useEffect(() => {
    const element = canvas.current;
    const container = figure.current;
    if (!element || !container || !sceneAllowed()) return;
    let cancelled = false;
    const stop = new AbortController();
    const signal = stop.signal;

    const begin = async (): Promise<void> => {
      await afterLoad();
      if (cancelled || !hasWebGL()) return;
      setMode('loading');
      let live: SalonScene;
      try {
        live = await startScene(element, {
          view: 'model',
          onFrame: (points) => {
            for (const [i, point] of points.entries()) {
              const li = pins.current[i];
              if (li) li.style.transform = `translate(${point.x}px, ${point.y}px)`;
            }
          },
        });
      } catch (error) {
        report(error, 'model-start');
        setMode('still');
        return;
      }
      if (cancelled) {
        live.dispose();
        return;
      }
      scene.current = live;
      element.addEventListener(
        'webglcontextlost',
        (event) => {
          event.preventDefault();
          report(new Error('WebGL context lost'), 'model-context-lost');
          live.dispose();
          scene.current = null;
          setMode('still');
        },
        { signal },
      );
      // Drag to turn: half the width of the model is a full turn to one side.
      let drag: { x: number; turn: number; id: number } | null = null;
      element.addEventListener(
        'pointerdown',
        (event) => {
          drag = { x: event.clientX, turn: turn.current, id: event.pointerId };
          element.setPointerCapture(event.pointerId);
        },
        { signal },
      );
      element.addEventListener(
        'pointermove',
        (event) => {
          if (!drag || drag.id !== event.pointerId) return;
          const width = element.getBoundingClientRect().width || 1;
          turn.current = Math.min(
            Math.max(drag.turn + ((event.clientX - drag.x) / width) * 2, -1),
            1,
          );
          live.turn(turn.current);
        },
        { signal },
      );
      const end = (): void => {
        drag = null;
      };
      element.addEventListener('pointerup', end, { signal });
      element.addEventListener('pointercancel', end, { signal });
      requestAnimationFrame(() => setMode('live'));
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        void begin();
      },
      { rootMargin: '400px 0px' },
    );
    observer.observe(container);

    return () => {
      cancelled = true;
      observer.disconnect();
      stop.abort();
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  const turnBy = (delta: number): void => {
    turn.current = Math.min(Math.max(turn.current + delta, -1), 1);
    scene.current?.turn(turn.current);
  };

  return (
    <figure className="model" data-mode={mode} ref={figure}>
      <img
        className="model-still"
        src="/salon/model.webp"
        alt=""
        width={1000}
        height={760}
        loading="lazy"
        decoding="async"
      />
      <canvas className="model-canvas" ref={canvas} role="img" aria-label={label} />
      <ul className="pins">
        {stations.map((service, i) => {
          const price = formatPrice(service.priceMinor, service.currency, lang);
          return (
            <li
              key={service.id}
              className="pin"
              data-active={active === i ? '' : undefined}
              ref={(li) => {
                pins.current[i] = li;
              }}
            >
              <button
                type="button"
                className="pin-button"
                data-pin={i + 1}
                aria-label={t(lang, 'page.pin', { service: service.name[lang], price })}
                onClick={() => requestChoice(business.slug, service.id)}
                onPointerEnter={() => highlightStation(i)}
                onPointerLeave={() => highlightStation(-1)}
                onFocus={() => highlightStation(i)}
                onBlur={() => highlightStation(-1)}
              >
                <span>{service.name[lang]}</span>
                <span className="pin-price"> · {price}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="model-turn" hidden={mode !== 'live'}>
        <span className="model-hint muted">{t(lang, 'page.dragToTurn')}</span>
        <button
          type="button"
          className="turn-button"
          aria-label={t(lang, 'page.turnLeft')}
          onClick={() => turnBy(-turnStep)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 5l-7 7l7 7" />
          </svg>
        </button>
        <button
          type="button"
          className="turn-button"
          aria-label={t(lang, 'page.turnRight')}
          onClick={() => turnBy(turnStep)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 5l7 7l-7 7" />
          </svg>
        </button>
      </div>
    </figure>
  );
}
