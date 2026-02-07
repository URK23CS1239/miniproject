# Solar Flare Dashboard

A small dashboard showing solar flare events with interactive charts, a map, and playback features.

Features
- View and filter flares by date range
- KPI cards with trend indicators
- Live alerts banner
- Impact simulation overlay and fullscreen map
- Timeline playback and region search
- Backend API (Express + Mongoose)

Screenshots
Place screenshots in `client/screenshots/` and reference them here, for example:

![Dashboard](client/screenshots/dashboard-1.png)

Local setup (Windows)

Prerequisites:
- Node.js 16+ and npm
- MongoDB running locally or provide `MONGO_URI`

Install & run:
```powershell
cd "C:\Users\joyvi\OneDrive\Desktop\PROJECTS\SolarFlareApp"
npm install
# start backend
npm run server
# open in browser (backend serves client):
# http://localhost:5000
```

API Endpoints
- `GET /api/flares` — list flares
- `GET /api/flares/chart` — aggregated counts for charts

Contributing
- Fork, create a branch, add changes, open a PR.

License
Specify a license if desired.
# ☀️ Solar Flare Dashboard

A comprehensive real-time solar flare monitoring system with data sourced from NASA's DONKI API and a local MongoDB database. Features an interactive dashboard with filtering, pagination, data visualization, and CSV export capabilities.

## 🚀 Features

### Dashboard
- ✨ **Interactive Dashboard** - Clean, responsive UI with intuitive controls
- 🌓 **Light & Dark Themes** - Toggle between light and dark mode for comfortable viewing
- 📊 **Data Visualization** - Bar chart showing flares per date using Chart.js
- 📱 **Responsive Design** - Works seamlessly on desktop, tablet, and mobile devices

### Data Management
- 🛰️ **NASA API Integration** - Real-time data fetching from NASA's DONKI (Donki Object Notification and Knowledge Indexing)
- 💾 **Local Database** - MongoDB integration for persistent data storage
- 🔄 **Data Sync** - Sync NASA API data directly to local database
- 📊 **Dual Source Support** - Switch between NASA API and local database views

### Data Analysis & Filtering
- 🔽 **Filter by Class** - Filter solar flares by class type (X, M, C)
- 🔍 **Search** - Search flares by ID or class type
- 📑 **Pagination** - Navigate through results with customizable page size (5, 10, 20, 50 per page)
- 📈 **Statistics Cards** - Display total flares, X-Class, M-Class, and C-Class counts

### Viewing Options
- ⭐ **Latest 10 View** - Quick overview of the latest 10 solar flares
- 🔽 **Filter View** - Filter and view flares by class type
- 🔍 **Search & Pagination View** - Advanced search with full pagination controls

### Data Export
- 📥 **CSV Export** - Export filtered data as CSV for external analysis
- 📋 **Detailed Cards** - View flare details including ID, class, and peak time

## 📋 Tech Stack

### Backend
- **Node.js** - JavaScript runtime
- **Express.js** - Web framework
- **MongoDB** - NoSQL database
- **Mongoose** - MongoDB ODM
- **CORS** - Cross-Origin Resource Sharing
- **node-fetch** - Fetch API for Node.js
- **dotenv** - Environment variable management

### Frontend
- **React 18** - UI library (via CDN)
- **Chart.js** - Data visualization
- **Babel** - JSX transpilation
- **CSS3** - Styling with flexbox and grid

### Development Tools
- **nodemon** - Auto-restart development server
- **concurrently** - Run multiple processes simultaneously

## 🛠️ Installation & Setup

### Prerequisites
- Node.js 14+ and npm
- MongoDB (local or Atlas)
- NASA API Key (optional, DEMO_KEY available)

### 1. Clone Repository
```bash
git clone <repository-url>
cd SolarFlareApp
```

### 2. Install Dependencies
```bash
# Install server dependencies
npm install

# Install client dependencies (if using create-react-app)
cd client
npm install
cd ..
```

### 3. Configure Environment Variables
Create a `.env` file in the root directory:
```env
# Server Configuration
PORT=5000
NODE_ENV=development

# Database
MONGO_URI=mongodb://localhost:27017/solarflare

# NASA API Key
NASA_API_KEY=DEMO_KEY

# Frontend
REACT_APP_API_URL=http://localhost:5000
```

**To get a NASA API key:**
1. Visit https://api.nasa.gov/
2. Sign up for a free API key
3. Add it to your `.env` file

### 4. Start MongoDB
If using local MongoDB:
```bash
mongod
```

If using MongoDB Atlas, update `MONGO_URI` with your connection string.

### 5. Run the Application

**Development Mode (with hot reload):**
```bash
npm run dev
```

This runs both server and client simultaneously.

**Production Mode:**
```bash
npm start
```

**Or run separately:**
```bash
# Terminal 1 - Start server
npm run server

# Terminal 2 - Start client
npm run client
```

### 6. Access the Application
Open your browser and navigate to:
```
http://localhost:5000
```

## 📡 API Endpoints

### Flares API (`/api/flares`)

#### Get All Flares (with pagination)
```
GET /api/flares?page=1&limit=10&classType=ALL
```
Response:
```json
{
  "data": [...],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 150,
    "pages": 15
  }
}
```

#### Get Statistics
```
GET /api/flares/stats
```
Response:
```json
{
  "total": 150,
  "xClass": 5,
  "mClass": 25,
  "cClass": 120
}
```

#### Get Latest 10 Flares
```
GET /api/flares/latest
```

#### Search Flares
```
GET /api/flares/search?query=C1.0
```

#### Get Flares by Class
```
GET /api/flares/class/X
GET /api/flares/class/M
GET /api/flares/class/C
```

#### Get Flares for Chart (grouped by date)
```
GET /api/flares/chart
```

#### Get Flares by Date Range
```
GET /api/flares/date-range?startDate=2024-01-01&endDate=2024-01-31
```

#### Create Flare
```
POST /api/flares
Content-Type: application/json

{
  "flrID": "SWO-FL-1",
  "classType": "C1.0",
  "peakTime": "2024-01-15T12:30:00Z"
}
```

#### Seed Test Data
```
POST /api/flares/seed
```

### NASA API (`/api/nasa`)

#### Get NASA DONKI Flares
```
GET /api/nasa/donki/flares?startDate=2024-01-01&endDate=2024-01-31
```

#### Sync NASA Data to Database
```
POST /api/nasa/sync
```
Response:
```json
{
  "success": true,
  "saved": 10,
  "duplicates": 5,
  "total": 15,
  "message": "Synced 10 new flares, 5 already existed"
}
```

## 🗄️ Database Schema

### Flare Model
```javascript
{
  _id: ObjectId,
  flrID: String,           // Unique flare identifier
  classType: String,       // X, M, C class
  peakTime: Date,          // Peak intensity time
  seededAt: Date           // When record was created
}
```

## 🎨 UI Components & Features

### Header
- App title with logo
- Theme toggle (Light/Dark mode)
- CSV export button

### Data Source Controls
- Switch between Local Database and NASA API
- Load latest NASA data
- Sync NASA data to local database

### Statistics Section
- Total flares count
- X-Class flares count (danger level: critical)
- M-Class flares count (danger level: high)
- C-Class flares count (danger level: moderate)

### Navigation Tabs
1. **Latest 10** - Quick view of latest flares
2. **Filter by Class** - Browse by flare class
3. **Search & Pagination** - Advanced search with pagination

### Filtering & Search
- Filter by class type (ALL, X, M, C)
- Text search by flare ID or class
- Page size selection (5, 10, 20, 50)

### Visualization
- Bar chart showing flares per date
- Interactive chart with legend
- Responsive canvas sizing

### Flare Cards
- Flare ID
- Class type
- Peak time (formatted)
- Clean card layout

### Pagination Controls
- First, Previous, Next, Last buttons
- Page number selector
- Disabled state for boundary pages

## 🚀 Usage Guide

### 1. Viewing Flares
- Navigate to **Latest 10** tab to see recent flares
- Use **Filter by Class** to view specific flare types
- Switch between Local and NASA data sources

### 2. Filtering & Searching
- Click class badges to filter (ALL, X, M, C)
- Type in search box to find flares by ID or class
- Use pagination to browse results

### 3. Exporting Data
- Apply filters/search as desired
- Click "⇩ Export CSV" button
- CSV file downloads with timestamp

### 4. Syncing Data
- Click "🔄 Sync NASA Data" to fetch latest from NASA
- Data is saved to local database
- Use Local Database view to see synced data

### 5. Analyzing Data
- View statistics cards for quick overview
- Check chart for flares per date trends
- Adjust page size for detailed review

## 📊 Example Workflows

### Workflow 1: Monitor Latest Activity
1. Open dashboard
2. View "Latest 10" tab (default)
3. Observe recent flares and statistics
4. Toggle dark mode if needed

### Workflow 2: Analyze X-Class Events
1. Go to "Filter by Class" tab
2. Click "X-Class" badge
3. Review X-Class flares
4. Check chart for X-Class patterns

### Workflow 3: Export for Analysis
1. Apply desired filters
2. Adjust page size or navigate pages
3. Click "⇩ Export CSV"
4. Open in Excel/Google Sheets

### Workflow 4: Update Local Data
1. Click "🔄 Sync NASA Data"
2. Wait for sync confirmation
3. Switch to "Local Database"
4. View newly synced flares

## 🔧 Configuration

### NASA API Key
Update `.env`:
```env
NASA_API_KEY=your_api_key_here
```

### Database Connection
For MongoDB Atlas:
```env
MONGO_URI=mongodb+srv://username:password@cluster.mongodb.net/solarflare
```

### Server Port
```env
PORT=5000
```

### Environment
```env
NODE_ENV=development  # or production
```

## 📱 Responsive Breakpoints

- **Desktop**: 1200px+ (full layout)
- **Tablet**: 768px - 1199px (adjusted grid)
- **Mobile**: <768px (stacked layout)

## 🐛 Troubleshooting

### MongoDB Connection Error
```
Error: connect ECONNREFUSED 127.0.0.1:27017
```
Solution: Ensure MongoDB is running or update MONGO_URI

### NASA API Errors
- Check your API key in `.env`
- Verify internet connection
- Check API rate limits (2000 requests/hour)

### Chart Not Displaying
- Ensure Chart.js is loaded
- Check browser console for errors
- Verify data has peakTime values

### CORS Errors
- Ensure CORS is enabled in server.js
- Check frontend URL matches backend configuration

## 📈 Performance Tips

1. **Pagination**: Use smaller page sizes for better performance
2. **Filters**: Apply filters early to reduce data
3. **Export**: Export only filtered data needed
4. **Sync**: Schedule syncs during off-peak hours
5. **Database**: Create indexes on frequently searched fields

## 🔐 Security Considerations

1. Never commit `.env` file with real API keys
2. Use environment variables for sensitive data
3. Validate all API inputs on backend
4. Implement rate limiting in production
5. Use HTTPS in production

## 📝 License

This project is open source and available under the MIT License.

## 🤝 Contributing

Contributions are welcome! Please follow these steps:
1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## 📞 Support

For issues or questions:
1. Check existing GitHub issues
2. Create a new issue with detailed description
3. Include error messages and screenshots
4. Provide steps to reproduce

## 🔗 Resources

- [NASA DONKI API Documentation](https://api.nasa.gov/)
- [React Documentation](https://react.dev/)
- [Chart.js Documentation](https://www.chartjs.org/)
- [MongoDB Documentation](https://docs.mongodb.com/)
- [Express.js Guide](https://expressjs.com/)

## 🌟 Future Enhancements

- [ ] Real-time notifications
- [ ] Advanced analytics dashboard
- [ ] Multi-user support with authentication
- [ ] Historical data analysis
- [ ] Prediction algorithms
- [ ] Mobile app (React Native)
- [ ] API rate limit management
- [ ] Data backup and recovery
- [ ] Custom alert thresholds
- [ ] Integration with other space weather APIs

---

**Made with ☀️ for monitoring solar activity**
