import { mascotSvg, type MascotPose } from "@/lib/brand/mascot"
import { cn } from "@/lib/utils"

/**
 * Kolqi, la mascota en vector. El SVG sale de lib/brand/mascot (contenido propio,
 * sin datos del usuario), así que se inserta tal cual.
 */
export function Mascot({
    pose = "wave",
    className,
    float = false,
    label,
}: {
    pose?: MascotPose
    className?: string
    /** Un vaivén suave; se apaga si el sistema pide menos movimiento */
    float?: boolean
    label?: string
}) {
    return (
        <span
            className={cn("block [&>svg]:h-full [&>svg]:w-full", float && "motion-safe:animate-[kq-float_5s_ease-in-out_infinite]", className)}
            dangerouslySetInnerHTML={{ __html: mascotSvg(pose, label) }}
        />
    )
}
