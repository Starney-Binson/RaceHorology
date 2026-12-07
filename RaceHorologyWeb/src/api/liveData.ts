import { useEffect, useReducer } from 'react'
import type {
  CurrentRaceRunMessage,
  LiveDataMessage,
  OnTrackEntry,
  Participant,
  RaceResultList,
  StartListEntry,
} from './types'

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected'

export interface LiveData {
  status: ConnectionStatus
  /** Next participants to start in the current run */
  onStart: StartListEntry[]
  onTrack: OnTrackEntry[]
  /** Participants who finished most recently, newest first */
  justFinished: Participant[]
  raceResult: RaceResultList | null
  currentRaceRun: CurrentRaceRunMessage['data'] | null
  lastUpdate: Date | null
}

/** Index (counted from 0) of the run currently timed; the server sends it counted from 1 */
export function currentRunIndex(liveData: LiveData): number | undefined {
  const run = Number(liveData.currentRaceRun?.run)
  return run > 0 ? run - 1 : undefined
}

const MAX_JUST_FINISHED = 3
const RECONNECT_DELAY_MS = 3000

const initialState: LiveData = {
  status: 'connecting',
  onStart: [],
  onTrack: [],
  justFinished: [],
  raceResult: null,
  currentRaceRun: null,
  lastUpdate: null,
}

type Action = { kind: 'status'; status: ConnectionStatus } | { kind: 'message'; message: LiveDataMessage }

function reduceMessage(state: LiveData, message: LiveDataMessage): LiveData {
  switch (message.type) {
    case 'onstart':
      return { ...state, onStart: message.data }
    case 'ontrack':
      return { ...state, onTrack: message.data }
    case 'raceresult':
      return { ...state, raceResult: message }
    case 'currentracerun':
      return { ...state, currentRaceRun: message.data, justFinished: [] }
    case 'event_participant': {
      const p = message.data.Participant
      if (message.data.EventType !== 'Finished' || state.justFinished.some((x) => x.StartNumber === p.StartNumber))
        return state
      return { ...state, justFinished: [p, ...state.justFinished].slice(0, MAX_JUST_FINISHED) }
    }
    default:
      return state
  }
}

function reducer(state: LiveData, action: Action): LiveData {
  if (action.kind === 'status')
    return { ...state, status: action.status }
  return { ...reduceMessage(state, action.message), lastUpdate: new Date() }
}

function liveDataUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/api/LiveData`
}

export interface LiveDataHandlers {
  onMessage: (message: LiveDataMessage) => void
  onStatus: (status: ConnectionStatus) => void
}

/**
 * Connects to the WebSocket /api/LiveData and passes every pushed message on.
 * Reconnects automatically if the connection is lost (e.g. RaceHorology restarted).
 * @returns Function that closes the connection
 */
export function connectLiveData({ onMessage, onStatus }: LiveDataHandlers): () => void {
  let socket: WebSocket | null = null
  let reconnectTimer: number | undefined
  let disposed = false

  const connect = () => {
    onStatus('connecting')
    socket = new WebSocket(liveDataUrl())
    socket.onopen = () => {
      onStatus('connected')
      // Any message makes the server send the current state of all lists
      socket?.send('init')
    }
    socket.onmessage = (e: MessageEvent<string>) => {
      let message: LiveDataMessage
      try {
        message = JSON.parse(e.data) as LiveDataMessage
      } catch {
        // Ignore malformed messages
        return
      }
      onMessage(message)
    }
    socket.onclose = () => {
      if (disposed)
        return
      onStatus('disconnected')
      reconnectTimer = window.setTimeout(connect, RECONNECT_DELAY_MS)
    }
  }

  connect()

  return () => {
    disposed = true
    window.clearTimeout(reconnectTimer)
    socket?.close()
  }
}

/** Keeps the live data pushed via the WebSocket /api/LiveData */
export function useLiveData(): LiveData {
  const [state, dispatch] = useReducer(reducer, initialState)

  useEffect(
    () =>
      connectLiveData({
        onMessage: (message) => dispatch({ kind: 'message', message }),
        onStatus: (status) => dispatch({ kind: 'status', status }),
      }),
    [],
  )

  return state
}
