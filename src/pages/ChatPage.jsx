import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, LoaderCircle, MessageCircle, Send, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import {
  deleteChatMessage,
  subscribeMembers,
  ensureGeneralChannel,
  loadOlderChatMessages,
  markChatChannelRead,
  sendChatMessage,
  subscribeChatMessages,
  subscribeGeneralChannel,
} from '../lib/firebase.js'
import { getInitials } from '../lib/workflow.js'

export default function ChatPage() {
  const { user, profile } = useAuth()
  const [members, setMembers] = useState([])
  const [channel, setChannel] = useState(null)
  const [channelLoading, setChannelLoading] = useState(true)
  const [messages, setMessages] = useState([])
  const [messagesLoading, setMessagesLoading] = useState(true)
  const [cursor, setCursor] = useState(null)
  const [hasMore, setHasMore] = useState(true)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [newMessages, setNewMessages] = useState(0)
  const listRef = useRef(null)
  const bottomRef = useRef(null)
  const pendingScrollHeight = useRef(null)
  const nearBottom = useRef(true)
  const lastLatestId = useRef(null)
  const memberById = useMemo(() => Object.fromEntries(members.map((member) => [member.id, member])), [members])

  useEffect(() => {
    if (!profile || profile.approval_status !== 'approved') {
      setMembers([])
      return undefined
    }
    return subscribeMembers(profile.role === 'admin', setMembers, (membersError) => setError(membersError.message))
  }, [profile?.id, profile?.role, profile?.approval_status])

  useEffect(() => {
    let active = true
    setChannelLoading(true)
    setError('')
    if (profile?.role === 'admin' && user?.uid) {
      ensureGeneralChannel(user.uid).catch((channelError) => {
        if (active) setError(channelError.message)
      })
    }
    const unsubscribe = subscribeGeneralChannel((nextChannel) => {
      if (!active) return
      setChannel(nextChannel)
      setChannelLoading(false)
    }, (channelError) => {
      if (!active) return
      setError(channelError.message)
      setChannelLoading(false)
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [profile?.role, user?.uid])

  useEffect(() => {
    if (!channel?.id || !user?.uid) {
      setMessages([])
      setMessagesLoading(false)
      return undefined
    }
    setMessages([])
    setMessagesLoading(true)
    setCursor(null)
    setHasMore(true)
    setError('')
    lastLatestId.current = null

    return subscribeChatMessages(channel.id, (result) => {
      const recentIds = new Set(result.messages.map((message) => message.id))
      const latestMessage = result.messages.at(-1)
      if (latestMessage) {
        if (lastLatestId.current && latestMessage.id !== lastLatestId.current && !nearBottom.current) {
          setNewMessages((count) => count + 1)
        }
        lastLatestId.current = latestMessage.id
        markChatChannelRead(channel.id, user.uid).catch((readError) => {
          console.warn('Could not update chat read position:', readError)
        })
      }
      setMessages((current) => {
        if (!current.length || !result.messages.length) return result.messages
        const oldestRecent = messageMillis(result.messages[0].created_at)
        const retainedOlder = current.filter((message) => {
          return !recentIds.has(message.id) && messageMillis(message.created_at) < oldestRecent
        })
        return [...retainedOlder, ...result.messages].sort((a, b) => messageMillis(a.created_at) - messageMillis(b.created_at))
      })
      setCursor((current) => current ?? result.cursor)
      setHasMore((current) => current && result.hasMore)
      setMessagesLoading(false)
      setError('')
    }, (messagesError) => {
      setError(messagesError.message)
      setMessagesLoading(false)
    })
  }, [channel?.id, user?.uid])

  useLayoutEffect(() => {
    const element = listRef.current
    if (!element) return
    if (pendingScrollHeight.current !== null) {
      element.scrollTop += element.scrollHeight - pendingScrollHeight.current
      pendingScrollHeight.current = null
    } else if (nearBottom.current) {
      bottomRef.current?.scrollIntoView({ behavior: messagesLoading ? 'auto' : 'smooth' })
    }
  }, [messages, messagesLoading])

  const loadOlder = useCallback(async () => {
    if (!channel?.id || !cursor || loadingOlder || !hasMore) return
    setLoadingOlder(true)
    if (listRef.current) pendingScrollHeight.current = listRef.current.scrollHeight
    try {
      const result = await loadOlderChatMessages(channel.id, cursor)
      setMessages((current) => {
        const existing = new Set(current.map((message) => message.id))
        return [...result.messages.filter((message) => !existing.has(message.id)), ...current]
      })
      setCursor(result.cursor ?? cursor)
      setHasMore(result.hasMore)
    } catch (loadError) {
      setError(loadError.message)
      pendingScrollHeight.current = null
    } finally {
      setLoadingOlder(false)
    }
  }, [channel?.id, cursor, hasMore, loadingOlder])

  const handleScroll = (event) => {
    const element = event.currentTarget
    nearBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 100
    if (nearBottom.current) setNewMessages(0)
    if (element.scrollTop < 70 && hasMore && !loadingOlder && cursor) loadOlder()
  }

  const submitMessage = async (event) => {
    event.preventDefault()
    const cleanBody = body.trim()
    if (!cleanBody || !channel?.id || !user?.uid || sending) return
    setSending(true)
    setError('')
    try {
      nearBottom.current = true
      await sendChatMessage(channel.id, user.uid, cleanBody)
      setBody('')
      setNewMessages(0)
    } catch (sendError) {
      setError(sendError.message)
    } finally {
      setSending(false)
    }
  }

  const removeMessage = async (message) => {
    if (message.author_id !== user?.uid && profile?.role !== 'admin') return
    if (!window.confirm('Delete this message?')) return
    try {
      await deleteChatMessage(channel.id, message.id)
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  const jumpToLatest = () => {
    nearBottom.current = true
    setNewMessages(0)
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <>
      <section className="page-intro chat-intro">
        <div>
          <span className="eyebrow"><span className="live-dot" /> THE TEAM, IN REAL TIME</span>
          <h1>Team chat<span className="hello-comma">.</span></h1>
          <p>A shared place for quick updates and good questions.</p>
        </div>
        <div className="chat-channel-pill"><span /> # general</div>
      </section>

      {error && <div className="inline-alert chat-alert">{error}</div>}
      <section className="chat-panel">
        <header className="chat-header">
          <div className="chat-channel-avatar"><MessageCircle size={18} /></div>
          <div><h2># general</h2><p>Everyone on the approved team</p></div>
          <span className="chat-live-label"><i /> Live</span>
        </header>

        {channelLoading ? (
          <div className="chat-state"><span className="spinner" />Opening the team channel…</div>
        ) : !channel ? (
          <div className="chat-state"><MessageCircle size={23} /><strong>The general channel is not set up yet.</strong><span>An admin needs to open Chat once to create it.</span></div>
        ) : (
          <>
            <div className="chat-message-list" ref={listRef} onScroll={handleScroll}>
              {hasMore && messages.length > 0 && <div className="chat-load-older">{loadingOlder ? <><LoaderCircle size={14} className="chat-spin" /> Loading older messages…</> : <span>Scroll up to load earlier messages</span>}</div>}
              {messagesLoading ? <div className="chat-state chat-inline-state"><span className="spinner" />Loading messages…</div> : messages.length ? messages.map((message, index) => {
                const member = memberById[message.author_id]
                const authorName = member?.full_name || (message.author_id === user?.uid ? profile?.full_name : 'Teammate')
                const previous = messages[index - 1]
                const grouped = previous?.author_id === message.author_id && sameDay(previous.created_at, message.created_at)
                const showDay = !previous || !sameDay(previous.created_at, message.created_at)
                const ownMessage = message.author_id === user?.uid
                return <div key={message.id} className="chat-message-wrap">
                  {showDay && <div className="chat-day-divider"><span>{formatDay(message.created_at)}</span></div>}
                  <article className={`chat-message ${grouped ? 'chat-message-grouped' : ''} ${ownMessage ? 'chat-message-own' : ''}`}>
                    {!grouped && <span className={`avatar chat-avatar ${ownMessage ? 'avatar-teal' : ''}`}>{getInitials(authorName)}</span>}
                    <div className="chat-message-main">
                      {!grouped && <div className="chat-message-meta"><strong>{authorName}</strong>{message.author_id === user?.uid && <em>You</em>}<time>{formatTime(message.created_at)}</time></div>}
                      <div className="chat-message-body">{message.body}</div>
                    </div>
                    {(ownMessage || profile?.role === 'admin') && <button className="chat-delete" title="Delete message" aria-label={`Delete message from ${authorName}`} onClick={() => removeMessage(message)}><Trash2 size={14} /></button>}
                  </article>
                </div>
              }) : <div className="chat-empty"><div><MessageCircle size={21} /></div><h3>Start the conversation.</h3><p>Share a quick update with the whole team.</p></div>}
              <div ref={bottomRef} />
            </div>
            {newMessages > 0 && <button className="chat-new-messages" onClick={jumpToLatest}><ArrowDown size={14} /> {newMessages} new {newMessages === 1 ? 'message' : 'messages'}</button>}
            <form className="chat-composer" onSubmit={submitMessage}>
              <textarea
                value={body}
                onChange={(event) => setBody(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault()
                    event.currentTarget.form?.requestSubmit()
                  }
                }}
                placeholder="Message #general…"
                rows={2}
                maxLength={2000}
                aria-label="Message the team"
                disabled={!channel || sending}
              />
              <div className="chat-composer-footer"><span>Enter to send · Shift + Enter for a new line</span><button className="button button-primary button-small" disabled={!body.trim() || sending || !channel}>{sending ? 'Sending…' : 'Send'} <Send size={14} /></button></div>
            </form>
          </>
        )}
      </section>
    </>
  )
}

function messageMillis(value) {
  if (!value) return 0
  if (typeof value.toMillis === 'function') return value.toMillis()
  if (typeof value.toDate === 'function') return value.toDate().getTime()
  const parsed = new Date(value).getTime()
  return Number.isNaN(parsed) ? 0 : parsed
}

function sameDay(a, b) {
  const left = new Date(messageMillis(a))
  const right = new Date(messageMillis(b))
  return left.toDateString() === right.toDateString()
}

function formatDay(value) {
  const date = new Date(messageMillis(value))
  if (!messageMillis(value)) return 'Just now'
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(date)
}

function formatTime(value) {
  if (!messageMillis(value)) return 'now'
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(messageMillis(value)))
}
