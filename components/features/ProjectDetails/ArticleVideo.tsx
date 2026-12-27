import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import figureStyles from './ProjectDetails.module.scss'
import styles from './ArticleVideo.module.scss'

interface ArticleVideoProps {
    /** File name under /images, without its ending. */
    src: string
    alt: string
    caption: string
    width: number
    height: number
}

const noSubscription = () => () => {}

const ArticleVideo: React.FC<ArticleVideoProps> = ({ src, alt, caption, width, height }) => {
    const video = useRef<HTMLVideoElement>(null)
    const [playing, setPlaying] = useState(false)
    // False in the static HTML, where the browser's own controls stand in.
    const ready = useSyncExternalStore(noSubscription, () => true, () => false)

    // A browser can refuse to play. The clip then waits for the button.
    const play = () => { video.current?.play().catch(() => setPlaying(false)) }

    useEffect(() => {
        const element = video.current
        if (!element) return
        // The browser's own controls can start the clip before this runs.
        if (!element.paused) {
            setPlaying(true)
            return
        }
        if (typeof IntersectionObserver === 'undefined') return
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

        const observer = new IntersectionObserver(entries => {
            if (entries.some(entry => entry.intersectionRatio >= 0.5)) {
                observer.disconnect()
                play()
            }
        }, { threshold: 0.5 })
        // A start with the button counts too: a clip that the visitor paused
        // stays paused.
        const stopWatching = () => observer.disconnect()
        element.addEventListener('play', stopWatching, { once: true })
        observer.observe(element)
        return () => {
            element.removeEventListener('play', stopWatching)
            observer.disconnect()
        }
    }, [])

    const action = playing ? 'Pause' : 'Play'

    return (
        <figure
            className={`${figureStyles.articleFigure} ${figureStyles.insetFigure} ${figureStyles.clip}`}
            data-layout="inset"
            data-side="auto"
            style={{
                '--figure-native-width': `${width}px`,
                '--figure-aspect-ratio': width / height,
            } as React.CSSProperties}
        >
            <video
                ref={video}
                className={styles.video}
                controls={!ready}
                muted
                playsInline
                preload="none"
                poster={`/images/${src}-poster.webp`}
                width={width}
                height={height}
                aria-label={alt}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => setPlaying(false)}
            >
                <source src={`/images/${src}.webm`} type="video/webm" />
                <source src={`/images/${src}.mp4`} type="video/mp4" />
            </video>
            <div className={styles.row}>
                <figcaption>{caption}</figcaption>
                <button
                    type="button"
                    className={`${styles.button} ${ready ? '' : styles.waiting}`}
                    aria-label={`${action} clip: ${alt}`}
                    onClick={() => playing ? video.current?.pause() : play()}
                >
                    {action}
                </button>
            </div>
        </figure>
    )
}

export default ArticleVideo
