import { memo, useEffect, useRef } from 'react';

interface Star {
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
}

const NUM_STARS = 20;
const LINK_DISTANCE = 150;
// Colors come from the host's CSS vars; re-reading them every frame forces a
// style recalculation 60 times a second, so refresh them once in a while.
const COLOR_REFRESH_MS = 2000;

// memo: mounted inside Writing, which re-renders on every keystroke
export const ConstellationBackground = memo(function ConstellationBackground() {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let width = canvas.width = window.innerWidth;
        let height = canvas.height = window.innerHeight;

        const stars: Star[] = Array.from({ length: NUM_STARS }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            vx: (Math.random() - 0.5) * 0.2,
            vy: (Math.random() - 0.5) * 0.2,
            size: Math.random() * 2
        }));

        let starColor = '#a19591';
        let lineColor = 'rgba(128, 128, 128, 0.2)';
        let lastColorRead = 0;

        const readColors = () => {
            const style = getComputedStyle(document.documentElement);
            starColor = style.getPropertyValue('--text-dim').trim() || starColor;
            lineColor = style.getPropertyValue('--border-dim').trim() || lineColor;
        };
        readColors();

        // Tracked so the loop actually stops on unmount — otherwise every mount
        // leaves another requestAnimationFrame chain running forever.
        let rafId = 0;

        const animate = (now: number) => {
            if (now - lastColorRead > COLOR_REFRESH_MS) {
                readColors();
                lastColorRead = now;
            }

            ctx.clearRect(0, 0, width, height);
            ctx.fillStyle = starColor;

            for (const star of stars) {
                star.x += star.vx;
                star.y += star.vy;

                if (star.x < 0) star.x = width;
                if (star.x > width) star.x = 0;
                if (star.y < 0) star.y = height;
                if (star.y > height) star.y = 0;

                ctx.beginPath();
                ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.strokeStyle = lineColor;
            ctx.lineWidth = 1;

            for (let i = 0; i < stars.length; i++) {
                for (let j = i + 1; j < stars.length; j++) {
                    const dx = stars[i].x - stars[j].x;
                    const dy = stars[i].y - stars[j].y;

                    if (Math.sqrt(dx * dx + dy * dy) < LINK_DISTANCE) {
                        ctx.beginPath();
                        ctx.moveTo(stars[i].x, stars[i].y);
                        ctx.lineTo(stars[j].x, stars[j].y);
                        ctx.stroke();
                    }
                }
            }

            rafId = requestAnimationFrame(animate);
        };

        const handleResize = () => {
            width = canvas.width = window.innerWidth;
            height = canvas.height = window.innerHeight;
        };

        window.addEventListener('resize', handleResize);
        rafId = requestAnimationFrame(animate);

        return () => {
            window.removeEventListener('resize', handleResize);
            cancelAnimationFrame(rafId);
        };
    }, []);

    return (
        <canvas
            ref={canvasRef}
            className="fixed inset-0 pointer-events-none z-0 opacity-50"
        />
    );
});
