import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Sidebar from './components/Sidebar'
import Dashboard from './pages/Dashboard'
import StoreDetail from './pages/StoreDetail'

export default function App() {
    return (
        <BrowserRouter>
            <div className="flex min-h-screen">
                <Sidebar />
                <main className="flex-1 ml-64 p-8">
                    <Routes>
                        <Route path="/" element={<Dashboard />} />
                        <Route path="/stores/:id" element={<StoreDetail />} />
                    </Routes>
                </main>
            </div>
        </BrowserRouter>
    )
}
