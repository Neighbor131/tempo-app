import { useState, useEffect, useRef } from 'react'
import {
  Check,
  Flame,
  Target,
  Plus,
  Trash2,
  Briefcase,
  Heart,
  Play,
  Pause,
  RotateCcw,
  Coffee,
  Timer,
  LayoutDashboard,
  BarChart3,
  Settings,
  ChevronLeft,
  ChevronRight,
  Clock,
  Zap,
  TrendingUp,
  Award,
  Bell,
} from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, AreaChart, Area, PieChart, Pie, Cell } from 'recharts'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'

const STORAGE_KEYS = {
  workGoals: 'tempo_work_goals',
  personalGoals: 'tempo_personal_goals',
  settings: 'tempo_settings',
  pomodoroSessions: 'tempo_pomodoro_sessions',
}

const initialWorkGoals = [
  { id: 1, text: 'Ship feature spec to team', done: true, category: 'work' },
  { id: 2, text: 'Review 3 pull requests', done: true, category: 'work' },
  { id: 3, text: 'Update project roadmap', done: false, category: 'work' },
  { id: 4, text: 'Sync with design on v2 mockups', done: false, category: 'work' },
  { id: 5, text: 'Write weekly status update', done: false, category: 'work' },
]

const initialPersonalGoals = [
  { id: 6, text: '30 min morning run', done: true, category: 'personal' },
  { id: 7, text: 'Read 20 pages of Atomic Habits', done: false, category: 'personal' },
  { id: 8, text: 'Meal prep for tomorrow', done: false, category: 'personal' },
  { id: 9, text: 'Call mom', done: true, category: 'personal' },
  { id: 10, text: '10 min meditation', done: false, category: 'personal' },
]

const weeklyData = [
  { day: 'Mon', focus: 4.2, goals: 8 },
  { day: 'Tue', focus: 5.1, goals: 9 },
  { day: 'Wed', focus: 3.8, goals: 7 },
  { day: 'Thu', focus: 6.0, goals: 10 },
  { day: 'Fri', focus: 4.5, goals: 8 },
  { day: 'Sat', focus: 2.1, goals: 4 },
  { day: 'Sun', focus: 1.5, goals: 3 },
]

const monthlyTrend = [
  { week: 'W1', completion: 72 },
  { week: 'W2', completion: 78 },
  { week: 'W3', completion: 85 },
  { week: 'W4', completion: 82 },
]

function readStorage(key, fallback) {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    return parsed ?? fallback
  } catch {
    return fallback
  }
}

function writeStorage(key, value) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage errors (quota/private mode)
  }
}

function playTimerEndSound() {
  if (typeof window === 'undefined') return
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) return

  const audioCtx = new AudioContextClass()
  const oscillator = audioCtx.createOscillator()
  const gainNode = audioCtx.createGain()

  oscillator.type = 'sine'
  oscillator.frequency.setValueAtTime(880, audioCtx.currentTime)
  gainNode.gain.setValueAtTime(0.001, audioCtx.currentTime)
  gainNode.gain.exponentialRampToValueAtTime(0.2, audioCtx.currentTime + 0.02)
  gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35)

  oscillator.connect(gainNode)
  gainNode.connect(audioCtx.destination)

  oscillator.start()
  oscillator.stop(audioCtx.currentTime + 0.35)

  oscillator.onended = () => {
    void audioCtx.close()
  }
}

function App() {
  const isNativePlatform = Capacitor.isNativePlatform()
  const persistedSettings = readStorage(STORAGE_KEYS.settings, {
    workDuration: 25,
    breakDuration: 5,
    dailyGoal: 4,
    soundEnabled: true,
    notificationsEnabled: true,
  })

  const [activeView, setActiveView] = useState('dashboard')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [workGoals, setWorkGoals] = useState(() => readStorage(STORAGE_KEYS.workGoals, initialWorkGoals))
  const [personalGoals, setPersonalGoals] = useState(() => readStorage(STORAGE_KEYS.personalGoals, initialPersonalGoals))
  const [newWorkTask, setNewWorkTask] = useState('')
  const [newPersonalTask, setNewPersonalTask] = useState('')
  const [showWorkInput, setShowWorkInput] = useState(false)
  const [showPersonalInput, setShowPersonalInput] = useState(false)

  const [workDuration, setWorkDuration] = useState(() => persistedSettings.workDuration ?? 25)
  const [breakDuration, setBreakDuration] = useState(() => persistedSettings.breakDuration ?? 5)
  const [dailyGoal, setDailyGoal] = useState(() => persistedSettings.dailyGoal ?? 4)
  const [soundEnabled, setSoundEnabled] = useState(() => persistedSettings.soundEnabled ?? true)
  const [notificationsEnabled, setNotificationsEnabled] = useState(() => persistedSettings.notificationsEnabled ?? true)

  const [pomodoroMode, setPomodoroMode] = useState('work')
  const [pomodoroTime, setPomodoroTime] = useState(workDuration * 60)
  const [pomodoroRunning, setPomodoroRunning] = useState(false)
  const [pomodoroSessions, setPomodoroSessions] = useState(() => readStorage(STORAGE_KEYS.pomodoroSessions, 2))
  const pomodoroRef = useRef(null)
  const importInputRef = useRef(null)
  const [backupNotice, setBackupNotice] = useState('')

  const WORK_DURATION = workDuration * 60
  const BREAK_DURATION = breakDuration * 60

  useEffect(() => {
    writeStorage(STORAGE_KEYS.workGoals, workGoals)
  }, [workGoals])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.personalGoals, personalGoals)
  }, [personalGoals])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.pomodoroSessions, pomodoroSessions)
  }, [pomodoroSessions])

  useEffect(() => {
    writeStorage(STORAGE_KEYS.settings, {
      workDuration,
      breakDuration,
      dailyGoal,
      soundEnabled,
      notificationsEnabled,
    })
  }, [workDuration, breakDuration, dailyGoal, soundEnabled, notificationsEnabled])

  useEffect(() => {
    if (!pomodoroRunning) return undefined

    pomodoroRef.current = setInterval(() => {
      setPomodoroTime((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)

    return () => clearInterval(pomodoroRef.current)
  }, [pomodoroRunning])

  useEffect(() => {
    if (pomodoroTime !== 0) return

    setPomodoroRunning(false)

    if (soundEnabled) {
      playTimerEndSound()
    }

    if (notificationsEnabled) {
      void triggerTimerNotification(pomodoroMode)
    }

    if (pomodoroMode === 'work') {
      setPomodoroSessions((prev) => prev + 1)
      setPomodoroMode('break')
      setPomodoroTime(BREAK_DURATION)
    } else {
      setPomodoroMode('work')
      setPomodoroTime(WORK_DURATION)
    }
  }, [pomodoroTime, pomodoroMode, BREAK_DURATION, WORK_DURATION, soundEnabled, notificationsEnabled])

  const requestNotificationPermission = async () => {
    if (isNativePlatform) {
      await LocalNotifications.requestPermissions()
      return
    }

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission()
    }
  }

  const triggerTimerNotification = async (mode) => {
    const title = mode === 'work' ? 'Focus session complete' : 'Break complete'
    const body = mode === 'work' ? 'Time for a short break.' : 'Time to get back to focus.'

    if (isNativePlatform) {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: Date.now() % 2147483647,
            title,
            body,
            schedule: { at: new Date(Date.now() + 200) },
          },
        ],
      })
      return
    }

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body })
    }
  }

  const handlePomodoroToggle = () => {
    setPomodoroRunning((prev) => !prev)
  }

  const handlePomodoroReset = () => {
    setPomodoroRunning(false)
    setPomodoroMode('work')
    setPomodoroTime(WORK_DURATION)
  }

  const handleSwitchToWork = () => {
    setPomodoroRunning(false)
    setPomodoroMode('work')
    setPomodoroTime(WORK_DURATION)
  }

  const handleSwitchToBreak = () => {
    setPomodoroRunning(false)
    setPomodoroMode('break')
    setPomodoroTime(BREAK_DURATION)
  }

  const pomodoroMinutes = Math.floor(pomodoroTime / 60)
  const pomodoroSeconds = pomodoroTime % 60
  const pomodoroTotal = pomodoroMode === 'work' ? WORK_DURATION : BREAK_DURATION
  const pomodoroProgress = ((pomodoroTotal - pomodoroTime) / pomodoroTotal) * 100
  const pomodoroCircumference = 2 * Math.PI * 46
  const pomodoroStrokeDashoffset = pomodoroCircumference - (pomodoroProgress / 100) * pomodoroCircumference

  const allGoals = [...workGoals, ...personalGoals]
  const totalGoals = allGoals.length
  const completedGoals = allGoals.filter((g) => g.done).length
  const progressPercent = totalGoals > 0 ? Math.round((completedGoals / totalGoals) * 100) : 0
  const remaining = totalGoals - completedGoals

  const circumference = 2 * Math.PI * 54
  const strokeDashoffset = circumference - (progressPercent / 100) * circumference

  const handleToggleWork = (id) => {
    setWorkGoals((prev) => prev.map((g) => (g.id === id ? { ...g, done: !g.done } : g)))
  }

  const handleTogglePersonal = (id) => {
    setPersonalGoals((prev) => prev.map((g) => (g.id === id ? { ...g, done: !g.done } : g)))
  }

  const handleDeleteWork = (id) => {
    setWorkGoals((prev) => prev.filter((g) => g.id !== id))
  }

  const handleDeletePersonal = (id) => {
    setPersonalGoals((prev) => prev.filter((g) => g.id !== id))
  }

  const handleAddWork = (e) => {
    if (e.key === 'Enter' && newWorkTask.trim()) {
      setWorkGoals((prev) => [...prev, { id: Date.now(), text: newWorkTask.trim(), done: false, category: 'work' }])
      setNewWorkTask('')
      setShowWorkInput(false)
    }
  }

  const handleAddPersonal = (e) => {
    if (e.key === 'Enter' && newPersonalTask.trim()) {
      setPersonalGoals((prev) => [...prev, { id: Date.now(), text: newPersonalTask.trim(), done: false, category: 'personal' }])
      setNewPersonalTask('')
      setShowPersonalInput(false)
    }
  }

  const handleWorkInputChange = (e) => {
    setNewWorkTask(e.target.value)
  }

  const handlePersonalInputChange = (e) => {
    setNewPersonalTask(e.target.value)
  }

  const handleToggleWorkInput = () => {
    setShowWorkInput((prev) => !prev)
  }

  const handleTogglePersonalInput = () => {
    setShowPersonalInput((prev) => !prev)
  }

  const handleToggleSidebar = () => {
    setSidebarCollapsed((prev) => !prev)
  }

  const handleNavDashboard = () => {
    setActiveView('dashboard')
  }

  const handleNavStats = () => {
    setActiveView('stats')
  }

  const handleNavSettings = () => {
    setActiveView('settings')
  }

  const handleWorkDurationChange = (e) => {
    const val = Number.parseInt(e.target.value, 10)
    if (Number.isNaN(val) || val <= 0) return
    setWorkDuration(val)
    if (!pomodoroRunning && pomodoroMode === 'work') {
      setPomodoroTime(val * 60)
    }
  }

  const handleBreakDurationChange = (e) => {
    const val = Number.parseInt(e.target.value, 10)
    if (Number.isNaN(val) || val <= 0) return
    setBreakDuration(val)
    if (!pomodoroRunning && pomodoroMode === 'break') {
      setPomodoroTime(val * 60)
    }
  }

  const handleDailyGoalChange = (e) => {
    const val = Number.parseInt(e.target.value, 10)
    if (Number.isNaN(val) || val <= 0) return
    setDailyGoal(val)
  }

  const handleToggleSound = () => {
    setSoundEnabled((prev) => !prev)
  }

  const handleToggleNotifications = () => {
    const next = !notificationsEnabled
    setNotificationsEnabled(next)
    if (next) {
      void requestNotificationPermission()
    }
  }

  const handleExportData = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      workGoals,
      personalGoals,
      pomodoroSessions,
      settings: {
        workDuration,
        breakDuration,
        dailyGoal,
        soundEnabled,
        notificationsEnabled,
      },
    }

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const stamp = new Date().toISOString().slice(0, 10)
    link.href = url
    link.download = `tempo-backup-${stamp}.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    setBackupNotice('Backup exported.')
  }

  const handleImportClick = () => {
    importInputRef.current?.click()
  }

  const handleImportData = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    try {
      const raw = await file.text()
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed.workGoals) || !Array.isArray(parsed.personalGoals)) {
        throw new Error('Invalid backup format')
      }

      setWorkGoals(parsed.workGoals)
      setPersonalGoals(parsed.personalGoals)
      setPomodoroSessions(Number.isFinite(parsed.pomodoroSessions) ? parsed.pomodoroSessions : 0)

      const nextSettings = parsed.settings ?? {}
      setWorkDuration(Number.isFinite(nextSettings.workDuration) && nextSettings.workDuration > 0 ? nextSettings.workDuration : 25)
      setBreakDuration(Number.isFinite(nextSettings.breakDuration) && nextSettings.breakDuration > 0 ? nextSettings.breakDuration : 5)
      setDailyGoal(Number.isFinite(nextSettings.dailyGoal) && nextSettings.dailyGoal > 0 ? nextSettings.dailyGoal : 4)
      setSoundEnabled(typeof nextSettings.soundEnabled === 'boolean' ? nextSettings.soundEnabled : true)
      setNotificationsEnabled(typeof nextSettings.notificationsEnabled === 'boolean' ? nextSettings.notificationsEnabled : true)
      setPomodoroRunning(false)
      setPomodoroMode('work')
      setPomodoroTime((Number.isFinite(nextSettings.workDuration) && nextSettings.workDuration > 0 ? nextSettings.workDuration : 25) * 60)
      setBackupNotice('Backup imported.')
    } catch {
      setBackupNotice('Import failed. Please use a valid Tempo backup file.')
    }
  }

  const handleResetAllData = () => {
    const confirmed = window.confirm('Reset all goals, sessions, and settings?')
    if (!confirmed) return

    setWorkGoals(initialWorkGoals)
    setPersonalGoals(initialPersonalGoals)
    setPomodoroSessions(0)
    setWorkDuration(25)
    setBreakDuration(5)
    setDailyGoal(4)
    setSoundEnabled(true)
    setNotificationsEnabled(true)
    setPomodoroRunning(false)
    setPomodoroMode('work')
    setPomodoroTime(25 * 60)
    setBackupNotice('All data reset to defaults.')
  }

  const today = new Date()
  const dayName = today.toLocaleDateString('en-US', { weekday: 'long' })
  const monthDay = today.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })
  const hour = today.getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'stats', label: 'Statistics', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ]

  const categoryData = [
    { name: 'Work', value: workGoals.filter((g) => g.done).length, total: workGoals.length },
    { name: 'Personal', value: personalGoals.filter((g) => g.done).length, total: personalGoals.length },
  ]

  const pieColors = ['#7C6BC4', '#D46B6B']

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-[#2D2A26] text-white px-3 py-2 rounded-lg text-[12px]">
          <p className="font-semibold">{label}</p>
          {payload.map((p, i) => (
            <p key={i} className="text-[11px] opacity-80">
              {p.name}: {p.value}
              {p.name === 'focus' ? 'h' : ''}
            </p>
          ))}
        </div>
      )
    }
    return null
  }

  return (
    <div className="min-h-screen md:h-screen flex flex-col md:flex-row bg-[#F8F6F3] overflow-hidden">
      <div className={`${sidebarCollapsed ? 'md:w-[72px]' : 'md:w-[240px]'} w-full bg-white border-b md:border-b-0 md:border-r border-[#EDE9E3] flex md:flex-col transition-all duration-300 md:flex-shrink-0`}>
        <div className="p-4 md:p-5 flex items-center gap-3 md:justify-start justify-between md:w-auto w-full">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#D4864E] flex items-center justify-center flex-shrink-0">
              <Zap className="w-5 h-5 text-white" />
            </div>
            {!sidebarCollapsed && <span className="text-[17px] font-extrabold text-[#2D2A26] tracking-tight">Tempo</span>}
          </div>
          <button onClick={handleToggleSidebar} className="hidden md:flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-[#A09383] hover:bg-[#F8F6F3] transition-colors duration-150">
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            {!sidebarCollapsed && <span className="text-[13px] font-medium">Collapse</span>}
          </button>
        </div>

        <nav className="flex md:flex-col gap-2 md:gap-0 overflow-x-auto md:overflow-visible px-3 pb-3 md:pb-0 md:mt-2 md:flex-1">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = activeView === item.id
            const handleClick = item.id === 'dashboard' ? handleNavDashboard : item.id === 'stats' ? handleNavStats : handleNavSettings
            return (
              <button
                key={item.id}
                onClick={handleClick}
                className={`md:w-full shrink-0 flex items-center gap-3 px-3 py-2.5 rounded-xl md:mb-1 transition-all duration-150 ${isActive ? 'bg-[#FFF3E8] text-[#D4864E]' : 'text-[#A09383] hover:bg-[#F8F6F3] hover:text-[#2D2A26]'}`}
              >
                <Icon className="w-[18px] h-[18px] flex-shrink-0" />
                {!sidebarCollapsed && <span className="text-[14px] font-medium">{item.label}</span>}
              </button>
            )
          })}
        </nav>

        {pomodoroRunning && (
          <div className="hidden md:block px-3 pb-4">
            <div className={`${sidebarCollapsed ? 'p-2' : 'p-3'} rounded-xl bg-[#FFF3E8] text-center`}>
              <p className="text-[18px] font-extrabold text-[#D4864E] tabular-nums">
                {String(pomodoroMinutes).padStart(2, '0')}:{String(pomodoroSeconds).padStart(2, '0')}
              </p>
              {!sidebarCollapsed && <p className="text-[11px] text-[#C4884E] font-medium mt-0.5">{pomodoroMode === 'work' ? 'Focusing...' : 'On break'}</p>}
            </div>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {activeView === 'dashboard' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
              <div>
                <p className="text-[13px] font-medium tracking-wide uppercase text-[#A09383]">
                  {dayName}, {monthDay}
                </p>
                <h1 className="text-[28px] font-extrabold text-[#2D2A26] tracking-tight mt-1">{greeting}.</h1>
              </div>
              <div className="flex items-center gap-3">
                <div className="px-3 py-1.5 rounded-full bg-[#FFF3E8] flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-[#D4864E]" />
                  <span className="text-[13px] font-bold text-[#D4864E]">12 day streak</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row gap-4 items-stretch mb-6">
              <div className="flex-1 bg-white rounded-2xl p-5 flex items-center gap-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <div className="relative w-[100px] h-[100px] flex-shrink-0">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                    <circle cx="60" cy="60" r="54" fill="none" stroke="#F0ECE6" strokeWidth="8" />
                    <circle cx="60" cy="60" r="54" fill="none" stroke={progressPercent === 100 ? '#5BA67D' : '#D4864E'} strokeWidth="8" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={strokeDashoffset} className="transition-all duration-500" />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[24px] font-extrabold text-[#2D2A26]">{progressPercent}%</span>
                    <span className="text-[10px] text-[#A09383] font-medium">done</span>
                  </div>
                </div>
                <div>
                  <p className="text-[14px] font-bold text-[#2D2A26] mb-0.5">Daily Progress</p>
                  <p className="text-[12px] text-[#A09383] leading-relaxed">
                    {completedGoals} of {totalGoals} goals.
                    {progressPercent === 100 ? ' Perfect!' : remaining <= 2 ? ' Almost!' : ''}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-1 gap-3 lg:w-[160px]">
                <div className="bg-white rounded-2xl p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#EDF5F0] flex items-center justify-center">
                    <Target className="w-4 h-4 text-[#5BA67D]" />
                  </div>
                  <div>
                    <p className="text-[20px] font-extrabold text-[#2D2A26] leading-none">{remaining}</p>
                    <p className="text-[11px] text-[#A09383] font-medium">Remaining</p>
                  </div>
                </div>
                <div className="bg-white rounded-2xl p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)] flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#EDE8FF] flex items-center justify-center">
                    <Clock className="w-4 h-4 text-[#7C6BC4]" />
                  </div>
                  <div>
                    <p className="text-[20px] font-extrabold text-[#2D2A26] leading-none">{pomodoroSessions}</p>
                    <p className="text-[11px] text-[#A09383] font-medium">Sessions</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] mb-6">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
                <div className="flex items-center gap-5">
                  <div className="relative w-[96px] h-[96px] flex-shrink-0">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                      <circle cx="50" cy="50" r="46" fill="none" stroke="#F0ECE6" strokeWidth="5" />
                      <circle cx="50" cy="50" r="46" fill="none" stroke={pomodoroMode === 'work' ? '#D4864E' : '#5BA67D'} strokeWidth="5" strokeLinecap="round" strokeDasharray={pomodoroCircumference} strokeDashoffset={pomodoroStrokeDashoffset} className="transition-all duration-1000" />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-[22px] font-extrabold text-[#2D2A26] tabular-nums">
                        {String(pomodoroMinutes).padStart(2, '0')}:{String(pomodoroSeconds).padStart(2, '0')}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-2.5">
                      <div className={`w-6 h-6 rounded-md flex items-center justify-center ${pomodoroMode === 'work' ? 'bg-[#FFF3E8]' : 'bg-[#EDF5F0]'}`}>
                        {pomodoroMode === 'work' ? <Timer className="w-3 h-3 text-[#D4864E]" /> : <Coffee className="w-3 h-3 text-[#5BA67D]" />}
                      </div>
                      <span className="text-[14px] font-bold text-[#2D2A26]">{pomodoroMode === 'work' ? 'Focus Time' : 'Break Time'}</span>
                    </div>
                    <div className="flex gap-1.5 mb-2.5">
                      <button onClick={handleSwitchToWork} className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors duration-150 ${pomodoroMode === 'work' ? 'bg-[#FFF3E8] text-[#D4864E]' : 'bg-[#F0ECE6] text-[#A09383] hover:bg-[#E8E2DA]'}`}>Work</button>
                      <button onClick={handleSwitchToBreak} className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors duration-150 ${pomodoroMode === 'break' ? 'bg-[#EDF5F0] text-[#5BA67D]' : 'bg-[#F0ECE6] text-[#A09383] hover:bg-[#E8E2DA]'}`}>Break</button>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={handlePomodoroToggle} className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12px] font-semibold transition-all duration-150 ${pomodoroRunning ? 'bg-[#F0ECE6] text-[#2D2A26] hover:bg-[#E8E2DA]' : pomodoroMode === 'work' ? 'bg-[#D4864E] text-white hover:bg-[#C07840]' : 'bg-[#5BA67D] text-white hover:bg-[#4D9169]'}`}>
                        {pomodoroRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        {pomodoroRunning ? 'Pause' : 'Start'}
                      </button>
                      <button onClick={handlePomodoroReset} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[12px] font-medium bg-[#F0ECE6] text-[#A09383] hover:bg-[#E8E2DA] transition-colors duration-150">
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
                <div className="text-left md:text-right">
                  <p className="text-[11px] text-[#A09383] font-medium mb-1.5">Sessions</p>
                  <div className="flex gap-1.5 md:justify-end">
                    {Array.from({ length: dailyGoal }, (_, i) => i + 1).map((i) => (
                      <div key={i} className={`w-3 h-3 rounded-full transition-colors duration-150 ${i <= pomodoroSessions ? 'bg-[#D4864E]' : 'bg-[#F0ECE6]'}`} />
                    ))}
                  </div>
                  <p className="text-[18px] font-extrabold text-[#2D2A26] mt-1">
                    {pomodoroSessions}
                    <span className="text-[13px] font-medium text-[#A09383]">/{dailyGoal}</span>
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-md bg-[#EDE8FF] flex items-center justify-center">
                      <Briefcase className="w-3 h-3 text-[#7C6BC4]" />
                    </div>
                    <h2 className="text-[14px] font-bold text-[#2D2A26]">Work</h2>
                    <span className="text-[11px] font-semibold text-[#A09383] bg-[#F0ECE6] px-1.5 py-0.5 rounded-full">{workGoals.filter((g) => g.done).length}/{workGoals.length}</span>
                  </div>
                  <button onClick={handleToggleWorkInput} className="w-6 h-6 rounded-md bg-[#F0ECE6] flex items-center justify-center hover:bg-[#E8E2DA] transition-colors duration-150">
                    <Plus className="w-3 h-3 text-[#A09383]" />
                  </button>
                </div>
                <div className="space-y-1.5">
                  {showWorkInput && (
                    <div className="bg-white rounded-xl px-3.5 py-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                      <input type="text" placeholder="Add a work goal..." value={newWorkTask} onChange={handleWorkInputChange} onKeyDown={handleAddWork} autoFocus className="w-full text-[13px] text-[#2D2A26] placeholder-[#C4BAA8] outline-none bg-transparent" />
                    </div>
                  )}
                  {workGoals.map((goal) => (
                    <div key={goal.id} className="group flex items-center gap-2.5 bg-white rounded-xl px-3.5 py-3 shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:shadow-[0_2px_8px_rgba(0,0,0,0.06)] transition-all duration-150">
                      <button onClick={() => handleToggleWork(goal.id)} className={`w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all duration-150 ${goal.done ? 'bg-[#5BA67D] border-[#5BA67D]' : 'border-[#D4CFC5] hover:border-[#A09383]'}`}>
                        {goal.done && <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />}
                      </button>
                      <span className={`flex-1 text-[13px] transition-all duration-150 ${goal.done ? 'line-through text-[#C4BAA8]' : 'text-[#2D2A26]'}`}>{goal.text}</span>
                      <button onClick={() => handleDeleteWork(goal.id)} className="opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity duration-150">
                        <Trash2 className="w-3 h-3 text-[#D4CFC5] hover:text-[#C4864E]" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-md bg-[#FFE8E8] flex items-center justify-center">
                      <Heart className="w-3 h-3 text-[#D46B6B]" />
                    </div>
                    <h2 className="text-[14px] font-bold text-[#2D2A26]">Personal</h2>
                    <span className="text-[11px] font-semibold text-[#A09383] bg-[#F0ECE6] px-1.5 py-0.5 rounded-full">{personalGoals.filter((g) => g.done).length}/{personalGoals.length}</span>
                  </div>
                  <button onClick={handleTogglePersonalInput} className="w-6 h-6 rounded-md bg-[#F0ECE6] flex items-center justify-center hover:bg-[#E8E2DA] transition-colors duration-150">
                    <Plus className="w-3 h-3 text-[#A09383]" />
                  </button>
                </div>
                <div className="space-y-1.5">
                  {showPersonalInput && (
                    <div className="bg-white rounded-xl px-3.5 py-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                      <input type="text" placeholder="Add a personal goal..." value={newPersonalTask} onChange={handlePersonalInputChange} onKeyDown={handleAddPersonal} autoFocus className="w-full text-[13px] text-[#2D2A26] placeholder-[#C4BAA8] outline-none bg-transparent" />
                    </div>
                  )}
                  {personalGoals.map((goal) => (
                    <div key={goal.id} className="group flex items-center gap-2.5 bg-white rounded-xl px-3.5 py-3 shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:shadow-[0_2px_8px_rgba(0,0,0,0.06)] transition-all duration-150">
                      <button onClick={() => handleTogglePersonal(goal.id)} className={`w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all duration-150 ${goal.done ? 'bg-[#5BA67D] border-[#5BA67D]' : 'border-[#D4CFC5] hover:border-[#A09383]'}`}>
                        {goal.done && <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />}
                      </button>
                      <span className={`flex-1 text-[13px] transition-all duration-150 ${goal.done ? 'line-through text-[#C4BAA8]' : 'text-[#2D2A26]'}`}>{goal.text}</span>
                      <button onClick={() => handleDeletePersonal(goal.id)} className="opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity duration-150">
                        <Trash2 className="w-3 h-3 text-[#D4CFC5] hover:text-[#C4864E]" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {progressPercent === 100 && (
              <div className="mt-6 bg-[#EDF5F0] rounded-2xl p-5 text-center">
                <div className="flex items-center justify-center gap-2 mb-1">
                  <Award className="w-5 h-5 text-[#3D7A54]" />
                  <p className="text-[18px] font-bold text-[#3D7A54]">All goals crushed!</p>
                </div>
                <p className="text-[13px] text-[#5BA67D]">12-day streak and counting. See you tomorrow.</p>
              </div>
            )}
          </div>
        )}

        {activeView === 'stats' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            <div className="mb-8">
              <p className="text-[13px] font-medium tracking-wide uppercase text-[#A09383]">This Week</p>
              <h1 className="text-[28px] font-extrabold text-[#2D2A26] tracking-tight mt-1">Statistics</h1>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
              <div className="bg-white rounded-2xl p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <div className="w-8 h-8 rounded-lg bg-[#FFF3E8] flex items-center justify-center mb-2.5">
                  <Clock className="w-4 h-4 text-[#D4864E]" />
                </div>
                <p className="text-[22px] font-extrabold text-[#2D2A26]">
                  27.2<span className="text-[13px] font-medium text-[#A09383]">h</span>
                </p>
                <p className="text-[11px] text-[#A09383] font-medium">Focus Time</p>
              </div>
              <div className="bg-white rounded-2xl p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <div className="w-8 h-8 rounded-lg bg-[#EDF5F0] flex items-center justify-center mb-2.5">
                  <Target className="w-4 h-4 text-[#5BA67D]" />
                </div>
                <p className="text-[22px] font-extrabold text-[#2D2A26]">
                  49<span className="text-[13px] font-medium text-[#A09383]">/56</span>
                </p>
                <p className="text-[11px] text-[#A09383] font-medium">Goals Hit</p>
              </div>
              <div className="bg-white rounded-2xl p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <div className="w-8 h-8 rounded-lg bg-[#EDE8FF] flex items-center justify-center mb-2.5">
                  <TrendingUp className="w-4 h-4 text-[#7C6BC4]" />
                </div>
                <p className="text-[22px] font-extrabold text-[#2D2A26]">
                  88<span className="text-[13px] font-medium text-[#A09383]">%</span>
                </p>
                <p className="text-[11px] text-[#A09383] font-medium">Completion</p>
              </div>
              <div className="bg-white rounded-2xl p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <div className="w-8 h-8 rounded-lg bg-[#FFE8E8] flex items-center justify-center mb-2.5">
                  <Flame className="w-4 h-4 text-[#D46B6B]" />
                </div>
                <p className="text-[22px] font-extrabold text-[#2D2A26]">12</p>
                <p className="text-[11px] text-[#A09383] font-medium">Day Streak</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 mb-6">
              <div className="lg:col-span-3 bg-white rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <h3 className="text-[14px] font-bold text-[#2D2A26] mb-4">Focus Hours</h3>
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={weeklyData} barCategoryGap="25%">
                    <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#A09383' }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#A09383' }} />
                    <Tooltip content={CustomTooltip} />
                    <Bar dataKey="focus" fill="#D4864E" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="lg:col-span-2 bg-white rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <h3 className="text-[14px] font-bold text-[#2D2A26] mb-3">By Category</h3>
                <ResponsiveContainer width="100%" height={120}>
                  <PieChart>
                    <Pie data={categoryData} cx="50%" cy="50%" innerRadius={35} outerRadius={50} dataKey="value" strokeWidth={0}>
                      {categoryData.map((entry, index) => (
                        <Cell key={index} fill={pieColors[index]} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex justify-center gap-4 mt-2">
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#7C6BC4]" />
                    <span className="text-[11px] text-[#A09383] font-medium">Work ({categoryData[0].value}/{categoryData[0].total})</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#D46B6B]" />
                    <span className="text-[11px] text-[#A09383] font-medium">Personal ({categoryData[1].value}/{categoryData[1].total})</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
              <h3 className="text-[14px] font-bold text-[#2D2A26] mb-4">Monthly Completion Trend</h3>
              <ResponsiveContainer width="100%" height={160}>
                <AreaChart data={monthlyTrend}>
                  <XAxis dataKey="week" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#A09383' }} />
                  <YAxis domain={[60, 100]} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#A09383' }} />
                  <Tooltip content={CustomTooltip} />
                  <Area type="monotone" dataKey="completion" stroke="#5BA67D" fill="#EDF5F0" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {activeView === 'settings' && (
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            <div className="mb-8">
              <p className="text-[13px] font-medium tracking-wide uppercase text-[#A09383]">Preferences</p>
              <h1 className="text-[28px] font-extrabold text-[#2D2A26] tracking-tight mt-1">Settings</h1>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] mb-4">
              <div className="flex items-center gap-2.5 mb-5">
                <div className="w-8 h-8 rounded-lg bg-[#FFF3E8] flex items-center justify-center">
                  <Timer className="w-4 h-4 text-[#D4864E]" />
                </div>
                <h2 className="text-[15px] font-bold text-[#2D2A26]">Pomodoro Timer</h2>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[14px] font-medium text-[#2D2A26]">Work Duration</p>
                    <p className="text-[12px] text-[#A09383]">Length of each focus session</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="number" value={workDuration} onChange={handleWorkDurationChange} className="w-16 text-center text-[14px] font-semibold text-[#2D2A26] bg-[#F8F6F3] rounded-lg px-2 py-1.5 outline-none border border-[#EDE9E3] focus:border-[#D4864E] transition-colors duration-150" />
                    <span className="text-[12px] text-[#A09383]">min</span>
                  </div>
                </div>
                <div className="h-px bg-[#F0ECE6]" />
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[14px] font-medium text-[#2D2A26]">Break Duration</p>
                    <p className="text-[12px] text-[#A09383]">Rest time between sessions</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="number" value={breakDuration} onChange={handleBreakDurationChange} className="w-16 text-center text-[14px] font-semibold text-[#2D2A26] bg-[#F8F6F3] rounded-lg px-2 py-1.5 outline-none border border-[#EDE9E3] focus:border-[#D4864E] transition-colors duration-150" />
                    <span className="text-[12px] text-[#A09383]">min</span>
                  </div>
                </div>
                <div className="h-px bg-[#F0ECE6]" />
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[14px] font-medium text-[#2D2A26]">Daily Session Goal</p>
                    <p className="text-[12px] text-[#A09383]">Target pomodoro sessions per day</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="number" value={dailyGoal} onChange={handleDailyGoalChange} className="w-16 text-center text-[14px] font-semibold text-[#2D2A26] bg-[#F8F6F3] rounded-lg px-2 py-1.5 outline-none border border-[#EDE9E3] focus:border-[#D4864E] transition-colors duration-150" />
                    <span className="text-[12px] text-[#A09383]">sessions</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
              <div className="flex items-center gap-2.5 mb-5">
                <div className="w-8 h-8 rounded-lg bg-[#EDE8FF] flex items-center justify-center">
                  <Bell className="w-4 h-4 text-[#7C6BC4]" />
                </div>
                <h2 className="text-[15px] font-bold text-[#2D2A26]">Notifications</h2>
              </div>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[14px] font-medium text-[#2D2A26]">Sound</p>
                    <p className="text-[12px] text-[#A09383]">Play sound when timer ends</p>
                  </div>
                  <button onClick={handleToggleSound} className={`w-11 h-6 rounded-full transition-colors duration-200 flex items-center ${soundEnabled ? 'bg-[#D4864E] justify-end' : 'bg-[#E8E2DA] justify-start'}`}>
                    <div className="w-5 h-5 bg-white rounded-full shadow-sm mx-0.5" />
                  </button>
                </div>
                <div className="h-px bg-[#F0ECE6]" />
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[14px] font-medium text-[#2D2A26]">Reminders</p>
                    <p className="text-[12px] text-[#A09383]">Session-end browser notifications</p>
                  </div>
                  <button onClick={handleToggleNotifications} className={`w-11 h-6 rounded-full transition-colors duration-200 flex items-center ${notificationsEnabled ? 'bg-[#D4864E] justify-end' : 'bg-[#E8E2DA] justify-start'}`}>
                    <div className="w-5 h-5 bg-white rounded-full shadow-sm mx-0.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] mt-4">
              <h2 className="text-[15px] font-bold text-[#2D2A26] mb-3">Data Backup</h2>
              <p className="text-[12px] text-[#A09383] mb-4">Export your data to a file and import it back on this or another device.</p>
              <input ref={importInputRef} type="file" accept="application/json" className="hidden" onChange={handleImportData} />
              <div className="flex flex-wrap gap-2">
                <button onClick={handleExportData} className="px-3 py-2 rounded-xl text-[12px] font-semibold bg-[#D4864E] text-white hover:bg-[#C07840] transition-colors">Export Backup</button>
                <button onClick={handleImportClick} className="px-3 py-2 rounded-xl text-[12px] font-semibold bg-[#F0ECE6] text-[#2D2A26] hover:bg-[#E8E2DA] transition-colors">Import Backup</button>
                <button onClick={handleResetAllData} className="px-3 py-2 rounded-xl text-[12px] font-semibold bg-[#FFE8E8] text-[#B74F4F] hover:bg-[#FFDADA] transition-colors">Reset All Data</button>
              </div>
              {backupNotice && <p className="text-[12px] text-[#A09383] mt-3">{backupNotice}</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default App
