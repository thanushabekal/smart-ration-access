import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import './App.css'
import { Bell } from 'lucide-react'

function getGreeting() {
  const hour = new Date().getHours()

  if (hour >= 5 && hour < 12) return 'Good morning'
  if (hour >= 12 && hour < 17) return 'Good afternoon'
  return 'Good evening'
}

// Convert GPS coordinates into a readable location
async function getReadableLocation(latitude, longitude) {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=14&addressdetails=1`
    )

    if (!response.ok) {
      throw new Error('Unable to fetch address')
    }

    const data = await response.json()
    const address = data.address || {}

    const parts = [
      address.village ||
        address.town ||
        address.city ||
        address.suburb ||
        address.hamlet,
      address.county || address.state_district,
      address.state,
    ].filter(Boolean)

    return parts.length
      ? [...new Set(parts)].join(', ')
      : data.display_name ||
          `Latitude: ${latitude.toFixed(5)}, Longitude: ${longitude.toFixed(5)}`
  } catch (error) {
    console.error('Reverse geocoding error:', error)

    return `Latitude: ${latitude.toFixed(5)}, Longitude: ${longitude.toFixed(5)}`
  }
}

function App() {
  const [greeting, setGreeting] = useState(getGreeting)
  const [activeTab, setActiveTab] = useState('Dashboard')

  // Location states
  const [userLocation, setUserLocation] = useState(() => {
    return localStorage.getItem('rationUserLocation') || ''
  })

  const [locationStatus, setLocationStatus] = useState(
    'Detecting location...'
  )

  const [manualLocation, setManualLocation] = useState('')
  const [isOnline, setIsOnline] = useState(true)

  const [pendingActions, setPendingActions] = useState(() => {
    const saved = localStorage.getItem('rationPendingActions')
    return saved ? JSON.parse(saved) : []
  })

  const [token, setToken] = useState(() => {
    const saved = localStorage.getItem('rationToken')
    return saved ? JSON.parse(saved) : null
  })

  const [tokenHistory, setTokenHistory] = useState(() => {
    const savedHistory = JSON.parse(
      localStorage.getItem('rationTokenHistory') || '[]'
    )

    const currentToken = JSON.parse(
      localStorage.getItem('rationToken') || 'null'
    )

    if (
      currentToken &&
      !savedHistory.some(
        (item) => item.tokenNumber === currentToken.tokenNumber
      )
    ) {
      return [currentToken, ...savedHistory]
    }

    return savedHistory
  })

  const [shopOpen, setShopOpen] = useState(() => {
    const saved = localStorage.getItem('shopOpen')
    return saved !== null ? JSON.parse(saved) : true
  })

  const [stockItems, setStockItems] = useState(() => {
    const saved = localStorage.getItem('rationStockItems')

    return saved
      ? JSON.parse(saved)
      : [
          { name: 'Rice', quantity: 120, unit: 'kg' },
          { name: 'Wheat', quantity: 15, unit: 'kg' },
          { name: 'Sugar', quantity: 40, unit: 'kg' },
          { name: 'Ragi', quantity: 0, unit: 'kg' },
          { name: 'Toor Dal', quantity: 25, unit: 'kg' },
          { name: 'Oil', quantity: 8, unit: 'litres' },
        ]
  })

  const [qrCode, setQrCode] = useState('')
  const [loading, setLoading] = useState(false)

  // Navigation menu
  const menuItems = [
    'Shopkeeper Dashboard',
    'Dashboard',
    'My Ration Card',
    'Shop Status',
    'Digital Tokens',
    'Token History',
  ]

  // Automatically detect location when the application loads
  useEffect(() => {
    const savedLocation = localStorage.getItem('rationUserLocation')

    if (savedLocation) {
      setUserLocation(savedLocation)
      setLocationStatus('Saved location loaded successfully')
      return
    }

    if (!navigator.geolocation) {
      setLocationStatus('GPS is not supported by this browser')
      return
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const latitude = position.coords.latitude
        const longitude = position.coords.longitude

        setLocationStatus('Converting GPS coordinates into address...')

        const readableLocation = await getReadableLocation(
          latitude,
          longitude
        )

        const latestSavedLocation = localStorage.getItem(
          'rationUserLocation'
        )

        const finalLocation = latestSavedLocation || readableLocation

        setUserLocation(finalLocation)

        if (!latestSavedLocation) {
          localStorage.setItem(
            'rationUserLocation',
            readableLocation
          )
          setLocationStatus('GPS location detected successfully')
        } else {
          setLocationStatus('Manual location loaded successfully')
        }
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          setLocationStatus('Location permission denied. Enter manually.')
        } else if (error.code === error.TIMEOUT) {
          setLocationStatus('Location request timed out. Try again.')
        } else {
          setLocationStatus('Unable to detect location. Enter manually.')
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    )
  }, [])

  // Update greeting automatically
  useEffect(() => {
    const interval = setInterval(() => {
      setGreeting(getGreeting())
    }, 60000)

    return () => clearInterval(interval)
  }, [])

  // Save shop status
  useEffect(() => {
    localStorage.setItem('shopOpen', JSON.stringify(shopOpen))
  }, [shopOpen])

  // Save stock information
  useEffect(() => {
    localStorage.setItem(
      'rationStockItems',
      JSON.stringify(stockItems)
    )
  }, [stockItems])

  // Save pending actions
  useEffect(() => {
    localStorage.setItem(
      'rationPendingActions',
      JSON.stringify(pendingActions)
    )
  }, [pendingActions])

  // Save token history
  useEffect(() => {
    localStorage.setItem(
      'rationTokenHistory',
      JSON.stringify(tokenHistory)
    )
  }, [tokenHistory])

  // Generate QR code whenever the token changes
  useEffect(() => {
    if (token) {
      QRCode.toDataURL(JSON.stringify(token))
        .then(setQrCode)
        .catch((error) => console.error('QR error:', error))
    } else {
      setQrCode('')
    }
  }, [token])

  // Record an action for failure logging demonstration
  function recordAction(actionName) {
    const newAction = {
      id: Date.now(),
      action: actionName,
      createdAt: new Date().toLocaleString(),
      status: isOnline ? 'Completed' : 'Pending',
    }

    setPendingActions((previous) => [
      ...previous,
      newAction,
    ])
  }

  // Retry pending actions
  function retryAction(id) {
    if (!isOnline) {
      alert(
        'You are offline. Please connect to the internet and retry.'
      )
      return
    }

    setPendingActions((previous) =>
      previous.map((item) =>
        item.id === id
          ? {
              ...item,
              status: 'Completed',
              completedAt: new Date().toLocaleString(),
            }
          : item
      )
    )
  }

  // Update ration stock
  function updateStock(index, change) {
    setStockItems((previous) =>
      previous.map((item, i) =>
        i === index
          ? {
              ...item,
              quantity: Math.max(0, item.quantity + change),
            }
          : item
      )
    )
  }

  // Mark a beneficiary token as served
  function markAsServed(tokenNumber) {
    const updatedHistory = tokenHistory.map((item) =>
      item.tokenNumber === tokenNumber
        ? { ...item, status: 'Served' }
        : item
    )

    setTokenHistory(updatedHistory)

    if (token?.tokenNumber === tokenNumber) {
      const updatedToken = {
        ...token,
        status: 'Served',
      }

      setToken(updatedToken)

      localStorage.setItem(
        'rationToken',
        JSON.stringify(updatedToken)
      )
    }
  }

  // Generate a new digital token (also allowed after a token is Served)
  function generateToken() {
    if (!shopOpen || loading) return

    setLoading(true)

    // Avoid reusing a token number already present in history
    let tokenNumber
    do {
      tokenNumber = 'R' + Math.floor(1000 + Math.random() * 9000)
    } while (tokenHistory.some((item) => item.tokenNumber === tokenNumber))

    const newToken = {
      tokenNumber,
      beneficiary: 'Ananya Kumar',
      shop: 'Fair Price Shop #104',
      date: new Date().toLocaleDateString('en-IN'),
      queuePosition: Math.floor(Math.random() * 10) + 1,
      status: 'Waiting',
    }

    localStorage.setItem('rationToken', JSON.stringify(newToken))
    setToken(newToken)
    setTokenHistory((previous) => [newToken, ...previous])
    setLoading(false)
  }

  // Cancel digital token
  function cancelToken() {
    if (!token) return

    const cancelledToken = {
      ...token,
      status: 'Cancelled',
    }

    const updatedHistory = tokenHistory.map((item) =>
      item.tokenNumber === token.tokenNumber
        ? cancelledToken
        : item
    )

    setTokenHistory(updatedHistory)

    localStorage.setItem(
      'rationTokenHistory',
      JSON.stringify(updatedHistory)
    )

    localStorage.removeItem('rationToken')

    setToken(null)
    setQrCode('')
  }

  // Save manually entered location
  function saveManualLocation() {
    if (!manualLocation.trim()) {
      alert('Please enter your location.')
      return
    }

    const location = manualLocation.trim()

    setUserLocation(location)

    localStorage.setItem(
      'rationUserLocation',
      location
    )

    setLocationStatus('Manual location saved successfully')
    setManualLocation('')
  }

  // Detect location again using GPS
  function detectLocationAgain() {
    if (!navigator.geolocation) {
      setLocationStatus(
        'GPS is not supported by this browser'
      )
      return
    }

    setLocationStatus('Detecting location...')

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const latitude = position.coords.latitude
        const longitude = position.coords.longitude

        setLocationStatus(
          'Converting GPS coordinates into address...'
        )

        const readableLocation = await getReadableLocation(
          latitude,
          longitude
        )

        setUserLocation(readableLocation)

        localStorage.setItem(
          'rationUserLocation',
          readableLocation
        )

        setLocationStatus(
          'GPS location detected successfully'
        )
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          setLocationStatus(
            'Location permission denied. Enter manually.'
          )
        } else if (error.code === error.TIMEOUT) {
          setLocationStatus(
            'Location request timed out. Try again.'
          )
        } else {
          setLocationStatus(
            'Unable to detect location. Enter manually.'
          )
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    )
  }

    // SHOPKEEPER DASHBOARD
  function renderShopkeeperDashboard() {
    const waitingTokens = tokenHistory.filter(
      (item) => item.status === 'Waiting'
    )

    return (
      <div className="shopkeeper-page">
        <div className="welcome">
          <div>
            <span className="eyebrow">
              SHOP MANAGEMENT PORTAL
            </span>
            <h1>Shopkeeper Dashboard</h1>
            <p>
              Manage ration distribution and beneficiary queues.
            </p>
          </div>
          <div className="welcome-icon">🏪</div>
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-top">
              <span>Shop Status</span>
              <span className="stat-icon green">⌖</span>
            </div>
            <h2 className={shopOpen ? 'open-status' : ''}>
              {shopOpen ? 'Open' : 'Closed'}
            </h2>
            <span className="status-text">
              Current shop status
            </span>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span>Waiting Queue</span>
              <span className="stat-icon blue">◷</span>
            </div>
            <h2>{waitingTokens.length}</h2>
            <span className="status-text">
              Beneficiaries waiting
            </span>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span>Total Tokens</span>
              <span className="stat-icon purple">▣</span>
            </div>
            <h2>{tokenHistory.length}</h2>
            <span className="status-text">
              All issued tokens
            </span>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span>Commodities</span>
              <span className="stat-icon orange">▤</span>
            </div>
            <h2>{stockItems.length}</h2>
            <span className="status-text">
              Managed stock items
            </span>
          </div>
        </div>

        <div className="panel shopkeeper-control">
          <div className="panel-heading">
            <div>
              <h3>Shop Operations</h3>
              <p>
                Control the availability of your ration shop.
              </p>
            </div>
            <span
              className={
                shopOpen
                  ? 'waiting-badge'
                  : 'cancelled-badge'
              }
            >
              {shopOpen ? 'Open' : 'Closed'}
            </span>
          </div>

          <button
            className="generate-button"
            onClick={() =>
              setShopOpen((previous) => !previous)
            }
          >
            {shopOpen ? 'Close Shop' : 'Open Shop'}
          </button>

          <div className="network-control">
            <h3>Network Connection</h3>
            <p>
              Network Status:{' '}
              <strong
                className={
                  isOnline ? 'open-status' : 'cancelled-badge'
                }
              >
                {isOnline ? 'Online' : 'Offline'}
              </strong>
            </p>

            <button
              className="serve-button"
              onClick={() =>
                setIsOnline((previous) => !previous)
              }
            >
              {isOnline ? 'Go Offline' : 'Go Online'}
            </button>
          </div>
        </div>

        <div className="panel stock-panel">
          <div className="panel-heading">
            <div>
              <h3>Failure Logging & Retry</h3>
              <p>
                Test how the app records actions when the network
                is unavailable.
              </p>
            </div>

            <span
              className={
                pendingActions.some(
                  (item) => item.status === 'Pending'
                )
                  ? 'low-stock-badge'
                  : 'waiting-badge'
              }
            >
              {
                pendingActions.filter(
                  (item) => item.status === 'Pending'
                ).length
              }{' '}
              Pending
            </span>
          </div>

          <button
            className="generate-button"
            onClick={() =>
              recordAction('Shop data sync request')
            }
          >
            Simulate Sync Request
          </button>

          {pendingActions.length === 0 ? (
            <div className="empty-history">
              <h3>No actions logged yet</h3>
              <p>
                Switch to Offline and simulate a sync request
                to create a pending action.
              </p>
            </div>
          ) : (
            <div className="history-list">
              {pendingActions.map((item) => (
                <div className="history-item" key={item.id}>
                  <div className="history-icon">↻</div>

                  <div className="history-info">
                    <h3>{item.action}</h3>
                    <p>Recorded: {item.createdAt}</p>
                    <span>Status: {item.status}</span>
                  </div>

                  {item.status === 'Pending' && (
                    <button
                      className="serve-button"
                      disabled={!isOnline}
                      onClick={() => retryAction(item.id)}
                    >
                      Retry
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="panel stock-panel">
          <div className="panel-heading">
            <div>
              <h3>Manage Ration Stock</h3>
              <p>
                Update available commodity quantities.
              </p>
            </div>
          </div>

          <div className="stock-list">
            {stockItems.map((item, index) => {
              const status =
                item.quantity === 0
                  ? 'Out of Stock'
                  : item.quantity <= 15
                    ? 'Low Stock'
                    : 'Available'

              return (
                <div className="stock-item" key={item.name}>
                  <div className="stock-item-icon">🌾</div>

                  <div className="stock-item-info">
                    <strong>{item.name}</strong>
                    <span>
                      {item.quantity} {item.unit} · {status}
                    </span>
                  </div>

                  <div className="stock-controls">
                    <button
                      onClick={() => updateStock(index, -5)}
                      aria-label={`Decrease ${item.name} stock`}
                    >
                      −
                    </button>

                    <button
                      onClick={() => updateStock(index, 5)}
                      aria-label={`Increase ${item.name} stock`}
                    >
                      +
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="panel stock-panel">
          <div className="panel-heading">
            <div>
              <h3>Beneficiary Queue</h3>
              <p>
                Manage beneficiaries waiting for ration collection.
              </p>
            </div>

            <span className="stock-label">
              {waitingTokens.length} Waiting
            </span>
          </div>

          {waitingTokens.length === 0 ? (
            <div className="empty-history">
              <h3>No beneficiaries waiting</h3>
              <p>Newly generated tokens will appear here.</p>
            </div>
          ) : (
            <div className="history-list">
              {waitingTokens.map((item) => (
                <div
                  className="history-item"
                  key={item.tokenNumber}
                >
                  <div className="history-icon">▣</div>

                  <div className="history-info">
                    <h3>{item.tokenNumber}</h3>
                    <p>{item.beneficiary}</p>
                    <span>
                      Queue position: #{item.queuePosition}
                    </span>
                  </div>

                  <button
                    className="serve-button"
                    disabled={!shopOpen}
                    onClick={() =>
                      markAsServed(item.tokenNumber)
                    }
                  >
                    Mark Served
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  // BENEFICIARY DASHBOARD

  // BENEFICIARY DASHBOARD
  function renderDashboard() {
    return (
      <>
        <div className="welcome dashboard-welcome">
          <div>
            <span className="eyebrow">
              BENEFICIARY DASHBOARD
            </span>
            <h1>{greeting}, Ananya Kumar!</h1>
            <p>
              Manage your ration services easily, all in one place.
            </p>
          </div>

          <div className="welcome-icon">🌾</div>
        </div>

        <div className="section-heading">
          <h2>Overview</h2>
          <p>Here's your ration access summary.</p>
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-top">
              <span>Ration Card</span>
              <span className="stat-icon blue">▤</span>
            </div>
            <h2>Active</h2>
            <span className="status-text">
              Your card is verified
            </span>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span>Assigned Shop</span>
              <span className="stat-icon green">⌖</span>
            </div>
            <h2>Shop #104</h2>
            <span className="status-text">
              Kushalnagar, Kodagu
            </span>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span>Shop Status</span>
              <span className="stat-icon orange">◷</span>
            </div>
            <h2 className={shopOpen ? 'open-status' : ''}>
              {shopOpen ? '● Open' : '● Closed'}
            </h2>
            <span className="status-text">
              {shopOpen
                ? 'Currently accepting tokens'
                : 'Not accepting tokens right now'}
            </span>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span>Current Token</span>
              <span className="stat-icon purple">▣</span>
            </div>
            <h2>
              {token ? token.tokenNumber : 'Not issued'}
            </h2>
            <span className="status-text">
              {token
                ? 'Token generated'
                : 'Generate a token to join the queue'}
            </span>
          </div>
        </div>

        <div className="panel location-panel">
          <div className="panel-heading">
            <div>
              <h3>📍 Your Current Location</h3>
              <p>
                Detect your location using GPS or enter it manually.
              </p>
            </div>
          </div>

          <p className="location-status">
            {locationStatus}
          </p>

          {userLocation && (
            <div className="location-display">
              <strong>Saved Location</strong>
              <p>{userLocation}</p>
            </div>
          )}

          <button
            className="serve-button"
            onClick={detectLocationAgain}
          >
            Detect My Location
          </button>

          <div className="manual-location">
            <input
              type="text"
              placeholder="Enter village, taluk or district"
              value={manualLocation}
              onChange={(event) =>
                setManualLocation(event.target.value)
              }
            />

            <button
              className="generate-button"
              onClick={saveManualLocation}
            >
              Save Location
            </button>
          </div>
        </div>

        <div className="lower-grid">
          <div className="panel quick-panel">
            <div className="panel-heading">
              <div>
                <h3>Quick Actions</h3>
                <p>
                  Access your frequently used services.
                </p>
              </div>
            </div>

            <div className="quick-actions">
              <button
                onClick={() => setActiveTab('Shop Status')}
              >
                <span className="action-icon green">⌖</span>
                <span>Check Shop Status</span>
                <span>→</span>
              </button>

              <button
                onClick={() => setActiveTab('Digital Tokens')}
              >
                <span className="action-icon blue">▣</span>
                <span>Generate Digital Token</span>
                <span>→</span>
              </button>

              <button
                onClick={() => setActiveTab('Token History')}
              >
                <span className="action-icon purple">◷</span>
                <span>View Token History</span>
                <span>→</span>
              </button>
            </div>
          </div>

          <div className="panel shop-panel dashboard-shop-panel">
            <div className="panel-heading">
              <div>
                <h3>My Ration Shop</h3>
                <p>Your assigned distribution centre.</p>
              </div>

              <span
                className={
                  shopOpen
                    ? 'open-badge'
                    : 'cancelled-badge'
                }
              >
                {shopOpen ? '● Open' : '● Closed'}
              </span>
            </div>

            <h2>Fair Price Shop #104</h2>
            <p className="shop-location">
              Kushalnagar, Kodagu
            </p>

            <div className="shop-divider"></div>

            <div className="shop-detail">
              <span>Today's status</span>
              <strong>
                {shopOpen ? 'Operational' : 'Temporarily Closed'}
              </strong>
            </div>

            <div className="shop-detail">
              <span>Queue availability</span>
              <strong>
                {shopOpen ? 'Available' : 'Unavailable'}
              </strong>
            </div>
          </div>
        </div>
      </>
    )
  }

  // DIGITAL TOKEN PAGE
  function renderTokenPage() {
    return (
      <div className="token-page">
        <div className="welcome">
          <div>
            <span className="eyebrow">
              DIGITAL QUEUE MANAGEMENT
            </span>
            <h1>Digital Ration Token</h1>
            <p>
              Generate your token and reduce waiting time at
              the ration shop.
            </p>
          </div>

          <div className="welcome-icon">🎟️</div>
        </div>

        <div className="panel token-panel">
          <h2>Generate your token</h2>

          <p className="token-description">
            Your assigned ration shop is Fair Price Shop #104,
            Kushalnagar, Kodagu.
          </p>

          {!token ? (
            <div className="generate-area">
              <div className="token-symbol">▣</div>
              <h3>Ready to join the queue?</h3>
              <p>
                Generate a digital token to receive your queue
                number and QR code.
              </p>

              <button
                className="generate-button"
                onClick={generateToken}
                disabled={loading || !shopOpen}
              >
                {loading
                  ? 'Generating...'
                  : shopOpen
                    ? 'Generate Digital Token'
                    : 'Shop Currently Closed'}
              </button>
            </div>
                      ) : (
            <div className="generated-token">
              <span className="open-badge">
                ● Token Generated
              </span>

              <h2 className="token-number">
                {token.tokenNumber}
              </h2>

              <p className="status-text">
                Your digital token number
              </p>

              {qrCode && (
                <div className="qr-container">
                  <img
                    src={qrCode}
                    alt="Digital token QR code"
                  />
                  <p>
                    Show this QR code at your ration shop
                  </p>
                </div>
              )}

              <div className="token-details">
                <div>
                  <span>Beneficiary</span>
                  <strong>{token.beneficiary}</strong>
                </div>

                <div>
                  <span>Assigned shop</span>
                  <strong>{token.shop}</strong>
                </div>

                <div>
                  <span>Issue date</span>
                  <strong>{token.date}</strong>
                </div>

                <div>
                  <span>Queue position</span>
                  <strong>#{token.queuePosition}</strong>
                </div>

                <div>
                  <span>Token status</span>
                  <strong className="open-status">
                    {token.status}
                  </strong>
                </div>
              </div>

              {token.status === 'Waiting' && (
                <button
                  className="cancel-button"
                  onClick={cancelToken}
                >
                  Cancel Token
                </button>
              )}

              {token.status === 'Served' && (
                <div className="generate-area served-token-area">
                  <h3>Your previous token has been served</h3>
                  <p>You can now generate a new token for your next visit.</p>
                  <button
                    className="generate-button"
                    onClick={generateToken}
                    disabled={loading || !shopOpen}
                  >
                    {loading
                      ? 'Generating...'
                      : shopOpen
                        ? 'Generate New Token'
                        : 'Shop Currently Closed'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  // SHOP STATUS PAGE
  function renderShopStatus() {
    return (
      <div className="shop-status-page">
        <div className="welcome">
          <div>
            <span className="eyebrow">
              RATION DISTRIBUTION CENTRE
            </span>
            <h1>Shop Status & Availability</h1>
            <p>
              Check your assigned shop's operating status and
              ration stock.
            </p>
          </div>

          <div className="welcome-icon">🏪</div>
        </div>

        <div className="panel shop-status-card">
          <div className="shop-status-heading">
            <div>
              <span className="eyebrow">
                YOUR ASSIGNED SHOP
              </span>
              <h2>Fair Price Shop #104</h2>
              <p>Kushalnagar, Kodagu, Karnataka</p>
            </div>

            <span
              className={
                shopOpen
                  ? 'open-badge'
                  : 'cancelled-badge'
              }
            >
              {shopOpen ? '● Open' : '● Closed'}
            </span>
          </div>

          <div className="shop-info-grid">
            <div>
              <span>Operating hours</span>
              <strong>9:00 AM – 5:00 PM</strong>
            </div>

            <div>
              <span>Today's status</span>
              <strong className={shopOpen ? 'open-status' : ''}>
                {shopOpen ? 'Operational' : 'Temporarily Closed'}
              </strong>
            </div>

            <div>
              <span>Queue availability</span>
              <strong>
                {shopOpen ? 'Available' : 'Unavailable'}
              </strong>
            </div>

            <div>
              <span>Shop ID</span>
              <strong>FPS-104</strong>
            </div>
          </div>
        </div>

        <div className="panel stock-panel">
          <div className="panel-heading">
            <div>
              <h3>Ration Stock Availability</h3>
              <p>
                Check the availability of essential commodities.
              </p>
            </div>

            <span className="stock-label">
              {stockItems.length} Items
            </span>
          </div>

          <div className="stock-list">
            {stockItems.map((item) => {
              const status =
                item.quantity === 0
                  ? 'Out of Stock'
                  : item.quantity <= 15
                    ? 'Low Stock'
                    : 'Available'

              return (
                <div className="stock-item" key={item.name}>
                  <div className="stock-item-icon">🌾</div>

                  <div className="stock-item-info">
                    <strong>{item.name}</strong>
                    <span>
                      {item.quantity} {item.unit} available
                    </span>
                  </div>

                  <span
                    className={
                      status === 'Available'
                        ? 'waiting-badge'
                        : status === 'Low Stock'
                          ? 'low-stock-badge'
                          : 'cancelled-badge'
                    }
                  >
                    {status}
                  </span>
                </div>
              )
            })}
          </div>

          <p className="stock-note">
            Last updated: 8 December 2026
          </p>

          <p className="stock-disclaimer">
            Demonstration data only. Stock figures are simulated
            and are not connected to the government PDS database.
          </p>
        </div>
      </div>
    )
  }

  // TOKEN HISTORY PAGE
  function renderTokenHistory() {
    return (
      <div className="history-page">
        <div className="welcome">
          <div>
            <span className="eyebrow">
              YOUR PREVIOUS TRANSACTIONS
            </span>
            <h1>Token History</h1>
            <p>
              View all your previously generated digital tokens.
            </p>
          </div>

          <div className="welcome-icon">📋</div>
        </div>

        <div className="panel history-panel">
          <div className="panel-heading">
            <div>
              <h3>My Tokens</h3>
              <p>Your digital token records.</p>
            </div>

            <span className="open-badge">
              {tokenHistory.length} Total
            </span>
          </div>

          {tokenHistory.length === 0 ? (
            <div className="empty-history">
              <div className="token-symbol">◷</div>
              <h3>No token history yet</h3>
              <p>
                Your generated tokens will appear here.
              </p>

              <button
                className="generate-button"
                onClick={() =>
                  setActiveTab('Digital Tokens')
                }
              >
                Generate Your First Token
              </button>
            </div>
          ) : (
            <div className="history-list">
              {tokenHistory.map((item, index) => (
                <div
                  className="history-item"
                  key={item.tokenNumber + index}
                >
                  <div className="history-icon">▣</div>

                  <div className="history-info">
                    <h3>{item.tokenNumber}</h3>
                    <p>{item.shop}</p>
                    <span>Issued on: {item.date}</span>
                  </div>

                  <div className="history-status">
                    <span
                      className={
                        item.status === 'Cancelled'
                          ? 'cancelled-badge'
                          : 'waiting-badge'
                      }
                    >
                      {item.status}
                    </span>

                    {item.queuePosition && (
                      <span>
                        Queue #{item.queuePosition}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  // MAIN APPLICATION LAYOUT
  return (
    <div className="app">
  <aside className="sidebar">
    <div className="brand">
      <div className="portal-logo">
        <span>🌾</span>
      </div>
      <div>
        <h2>Smart Ration</h2>
        <span>ACCESS PORTAL</span>
      </div>
    </div>

        <div className="menu-label">MAIN MENU</div>

        <nav>
          {menuItems.map((item) => (
            <button
              key={item}
              className={
                activeTab === item
                  ? 'menu-item active'
                  : 'menu-item'
              }
              onClick={() => setActiveTab(item)}
            >
              {item === 'Shopkeeper Dashboard' && '🏪'}
              {item === 'Dashboard' && '⌂'}
              {item === 'My Ration Card' && '▤'}
              {item === 'Shop Status' && '⌖'}
              {item === 'Digital Tokens' && '▣'}
              {item === 'Token History' && '◷'}

              <span>{item}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <h4>Need assistance?</h4>
            <p>
              We're here to help you access ration services.
            </p>

            <button
              onClick={() =>
                alert('Help and support coming soon!')
              }
            >
              Get Help
            </button>
          </div>

          <p className="portal-version">
            Smart Ration Access · v1.0
          </p>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <span className="breadcrumb">
              Smart Ration Access /
            </span>
            <strong>{activeTab}</strong>
          </div>

          <div className="profile">
            <div className="notification"><Bell size={20} /></div>
            <div className="avatar">AK</div>

            <div>
              <strong>Ananya Kumar</strong>
              <span>Beneficiary</span>
            </div>
          </div>
        </header>

        <section className="content">
          {activeTab === 'Shopkeeper Dashboard' &&
            renderShopkeeperDashboard()}

          {activeTab === 'Dashboard' &&
            renderDashboard()}

          {activeTab === 'Digital Tokens' &&
            renderTokenPage()}

          {activeTab === 'Token History' &&
            renderTokenHistory()}

          {activeTab === 'Shop Status' &&
            renderShopStatus()}

          {activeTab === 'My Ration Card' && (
            <div className="panel ration-card-panel">
              <div className="ration-card-heading">
                <div>
                  <h2>Digital Ration Card</h2>
                  <p className="token-description">
                    Beneficiary identification details
                  </p>
                </div>
                <span className="demo-label">DEMO CARD</span>
              </div>

              <div className="digital-ration-card">
                <div className="ration-card-top">
                  <div>
                    <h3>PUBLIC DISTRIBUTION SYSTEM</h3>
                    <p>Government Ration Card - Demo</p>
                  </div>
                  <span className="ration-card-icon">🏛️</span>
                </div>

                <div className="ration-card-body">
                  <div className="ration-avatar">AK</div>
                  <div>
                    <h2>Ananya Kumar</h2>
                    <p>Primary Beneficiary</p>
                  </div>
                </div>

                <div className="ration-card-details">
                  <div>
                    <span>Ration Card Number</span>
                    <strong>KA-SAMPLE-2026-104</strong>
                  </div>
                  <div>
                    <span>Card Category</span>
                    <strong>Priority Household (PHH)</strong>
                  </div>
                  <div>
                    <span>Fair Price Shop</span>
                    <strong>FPS-104</strong>
                  </div>
                  <div>
                    <span>Village</span>
                    <strong>Sample Village</strong>
                  </div>
                  <div>
                    <span>District</span>
                    <strong>Kodagu</strong>
                  </div>
                  <div>
                    <span>Family Members</span>
                    <strong>4 Members</strong>
                  </div>
                </div>

                <div className="ration-card-footer">
                  <span>Sample Digital Ration Card</span>
                  <span>NOT VALID FOR OFFICIAL USE</span>
                </div>
              </div>

              <p className="ration-card-note">
                This is a demonstration card containing fictional
                beneficiary information. It is not connected to
                government records.
              </p>
            </div>
          )}

          <footer>
            <span>Smart Ration Access</span>
            <span>
              Making ration distribution simpler and accessible.
            </span>
          </footer>
        </section>
      </main>
    </div>
  )
}

export default App