"use client"

import { useState } from "react"
import { HelpCircle, PlayCircle } from "lucide-react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

/** "?" de cada módulo: explicación breve y, cuando exista, el video tutorial. */
export function HelpButton({
    title,
    lines,
    videoUrl,
    className,
}: {
    title: string
    lines: string[]
    videoUrl?: string
    className?: string
}) {
    const [open, setOpen] = useState(false)
    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label={`Ayuda: ${title}`}
                className={cn("h-10 w-10 rounded-full flex items-center justify-center cursor-pointer shrink-0", className)}
            >
                <HelpCircle className="h-5 w-5" />
            </button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="sm:max-w-[420px] rounded-[2rem]">
                    <DialogTitle className="text-lg font-black">{title}</DialogTitle>
                    <ul className="space-y-2 text-sm text-muted-foreground">
                        {lines.map((line) => (
                            <li key={line}>{line}</li>
                        ))}
                    </ul>
                    {videoUrl ? (
                        <a href={videoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-extrabold text-primary">
                            <PlayCircle className="h-4 w-4" />
                            Ver video
                        </a>
                    ) : (
                        <p className="text-xs text-muted-foreground">Pronto habrá un video aquí.</p>
                    )}
                </DialogContent>
            </Dialog>
        </>
    )
}
