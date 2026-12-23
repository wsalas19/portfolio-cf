import Image from "next/image";
import { cn } from "@/lib/utils";

interface SectionArtProps {
	src: string;
	className?: string;
}

/**
 * Recorte pixel-art sin fondo para los encabezados de /blog y /tools. Solo
 * decoración: `alt` vacío y `aria-hidden` para que el lector de pantallas no lo
 * lea. El flotado va en el div interior porque el exterior lleva `pop`, y dos
 * `animation` en el mismo elemento se pisarían.
 */
export function SectionArt({ src, className }: SectionArtProps) {
	return (
		<div aria-hidden className={cn("pop shrink-0", className)}>
			<div className="art-float art-shadow">
				<Image
					src={src}
					alt=""
					width={520}
					height={520}
					className="h-auto w-full"
				/>
			</div>
		</div>
	);
}

export default SectionArt;
