"use client";
import React, { useRef, useEffect, useMemo } from "react";

type EasingName = "linear" | "ease-in" | "ease-out" | "ease-in-out";

interface ClickSparkProps {
	sparkColor?: string;
	sparkSize?: number;
	sparkRadius?: number;
	sparkCount?: number;
	duration?: number;
	easing?: EasingName;
	extraScale?: number;
	children?: React.ReactNode;
}

interface Spark {
	x: number;
	y: number;
	angle: number;
	startTime: number;
}

// Mobile detection helper
const isMobile = () => typeof window !== "undefined" && window.innerWidth < 768;

// Equivalentes CSS de cada easing, con el ease-in-out del sitio (mismo
// `--ease-smooth` que globals.css) como default.
const EASING_CURVES: Record<EasingName, [number, number, number, number]> = {
	linear: [0, 0, 1, 1],
	"ease-in": [0.42, 0, 1, 1],
	"ease-out": [0, 0, 0.58, 1],
	"ease-in-out": [0.65, 0, 0.35, 1],
};

/** cubic-bezier(x1, y1, x2, y2) resuelto con Newton sobre x -> y. */
function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
	const cx = 3 * x1;
	const bx = 3 * (x2 - x1) - cx;
	const ax = 1 - cx - bx;
	const cy = 3 * y1;
	const by = 3 * (y2 - y1) - cy;
	const ay = 1 - cy - by;
	const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
	const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
	const sampleDX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;

	return (x: number) => {
		let t = x;
		for (let i = 0; i < 8; i++) {
			const dx = sampleX(t) - x;
			if (Math.abs(dx) < 1e-6) break;
			const slope = sampleDX(t);
			if (Math.abs(slope) < 1e-6) break;
			t -= dx / slope;
		}
		return sampleY(Math.min(1, Math.max(0, t)));
	};
}

const ClickSpark: React.FC<ClickSparkProps> = ({
	sparkColor = "#fff",
	sparkSize = 10,
	sparkRadius = 15,
	sparkCount = 8,
	duration = 400,
	easing = "ease-in-out",
	extraScale = 1.0,
	children,
}) => {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const sparksRef = useRef<Spark[]>([]);
	const isVisibleRef = useRef(true);
	// El rAF solo corre mientras haya sparks. Antes quedaba encendido toda la
	// sesión, redibujando (y haciendo getContext) a 60fps para enseñar un canvas
	// vacío. handleClick usa este starter para reencenderlo.
	const startLoopRef = useRef<(() => void) | null>(null);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;

		const parent = canvas.parentElement;
		if (!parent) return;

		let resizeTimeout: ReturnType<typeof setTimeout>;

		const resizeCanvas = () => {
			const { width, height } = parent.getBoundingClientRect();
			if (canvas.width !== width || canvas.height !== height) {
				canvas.width = width;
				canvas.height = height;
			}
		};

		const handleResize = () => {
			clearTimeout(resizeTimeout);
			resizeTimeout = setTimeout(resizeCanvas, 100);
		};

		const ro = new ResizeObserver(handleResize);
		ro.observe(parent);

		resizeCanvas();

		return () => {
			ro.disconnect();
			clearTimeout(resizeTimeout);
		};
	}, []);

	// Intersection Observer to pause when not visible
	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;

		const observer = new IntersectionObserver(
			(entries) => {
				entries.forEach((entry) => {
					isVisibleRef.current = entry.isIntersecting;
					if (!entry.isIntersecting) {
						// Fuera de pantalla no quedan sparks y el rAF se apaga, así que
						// hay que limpiar el canvas aquí o el último frame se queda
						// pintado.
						sparksRef.current = [];
						canvas
							.getContext("2d")
							?.clearRect(0, 0, canvas.width, canvas.height);
					}
				});
			},
			{ threshold: 0 },
		);
		observer.observe(canvas);

		return () => observer.disconnect();
	}, []);

	const easeFunc = useMemo(() => {
		const [x1, y1, x2, y2] = EASING_CURVES[easing];
		return cubicBezier(x1, y1, x2, y2);
	}, [easing]);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;

		// Check for prefers-reduced-motion
		const prefersReducedMotion = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;

		let animationId = 0;

		const draw = (timestamp: number) => {
			if (prefersReducedMotion || !isVisibleRef.current) {
				sparksRef.current = [];
				ctx.clearRect(0, 0, canvas.width, canvas.height);
				return;
			}

			// Limpia y repinta lo que siga vivo; el filtro es también la condición
			// de parada, así que no hay que recorrer los sparks dos veces.
			ctx.clearRect(0, 0, canvas.width, canvas.height);
			sparksRef.current = sparksRef.current.filter((spark: Spark) => {
				const elapsed = timestamp - spark.startTime;
				if (elapsed >= duration) return false;

				const eased = easeFunc(elapsed / duration);
				const distance = eased * sparkRadius * extraScale;
				const lineLength = sparkSize * (1 - eased);

				const x1 = spark.x + distance * Math.cos(spark.angle);
				const y1 = spark.y + distance * Math.sin(spark.angle);
				const x2 = spark.x + (distance + lineLength) * Math.cos(spark.angle);
				const y2 = spark.y + (distance + lineLength) * Math.sin(spark.angle);

				ctx.strokeStyle = sparkColor;
				ctx.lineWidth = 2;
				ctx.beginPath();
				ctx.moveTo(x1, y1);
				ctx.lineTo(x2, y2);
				ctx.stroke();

				return true;
			});

			// Sin sparks no se reprograma: el loop se apaga solo.
			if (sparksRef.current.length > 0) {
				animationId = requestAnimationFrame(draw);
			}
		};

		startLoopRef.current = () => {
			animationId = requestAnimationFrame(draw);
		};

		return () => {
			cancelAnimationFrame(animationId);
			startLoopRef.current = null;
		};
	}, [
		sparkColor,
		sparkSize,
		sparkRadius,
		sparkCount,
		duration,
		easeFunc,
		extraScale,
	]);

	const handleClick = (e: React.MouseEvent<HTMLDivElement>): void => {
		const canvas = canvasRef.current;
		if (!canvas) return;

		// Check for prefers-reduced-motion
		const prefersReducedMotion = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;
		if (prefersReducedMotion) return;

		const rect = canvas.getBoundingClientRect();
		const x = e.clientX - rect.left;
		const y = e.clientY - rect.top;

		const now = performance.now();

		// Reduce particle count on mobile for performance
		const mobile = isMobile();
		const effectiveSparkCount = mobile
			? Math.max(4, Math.floor(sparkCount / 2))
			: sparkCount;

		const newSparks: Spark[] = Array.from(
			{ length: effectiveSparkCount },
			(_, i) => ({
				x,
				y,
				angle: (2 * Math.PI * i) / effectiveSparkCount,
				startTime: now,
			}),
		);

		// Si ya había sparks en vuelo el loop está encendido; solo se arranca
		// cuando estaba parado, o se duplicaría el rAF.
		const wasIdle = sparksRef.current.length === 0;
		sparksRef.current.push(...newSparks);
		if (wasIdle) startLoopRef.current?.();
	};

	return (
		<div className="relative w-full h-full" onClick={handleClick}>
			<canvas
				ref={canvasRef}
				className="absolute inset-0 pointer-events-none z-50"
			/>
			{children}
		</div>
	);
};

export default ClickSpark;
