import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { LanguageProvider } from './context/LanguageContext';
import { ToastProvider } from './context/ToastContext';
import CartPage from './pages/CartPage';
import CheckoutPage from './pages/CheckoutPage';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import ProductDetailsPage from './pages/ProductDetailsPage';
import ProductsPage from './pages/ProductsPage';
import RegisterPage from './pages/RegisterPage';
import ResetPasswordPage from './pages/ResetPasswordPage';

const CustomerDashboard = lazy(() => import('./pages/CustomerDashboard'));
const FarmerDashboard = lazy(() => import('./pages/FarmerDashboard'));
const DeliveryDashboard = lazy(() => import('./pages/DeliveryDashboard'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));

function PageLoader() {
    return (
        <div className="loading-box" style={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}>
            <div>
                <div className="spinner" />
                <p style={{ marginTop: '0.65rem' }}>Loading...</p>
            </div>
        </div>
    );
}

export default function App() {
    return (
        <BrowserRouter>
            <LanguageProvider>
                <ToastProvider>
                    <AuthProvider>
                        <CartProvider>
                            <Suspense fallback={<PageLoader />}>
                                <Routes>
                                    <Route path="/" element={<HomePage />} />
                                    <Route path="/products" element={<ProductsPage />} />
                                    <Route path="/product/:id" element={<ProductDetailsPage />} />
                                    <Route path="/cart" element={<CartPage />} />
                                    <Route path="/checkout" element={<CheckoutPage />} />
                                    <Route path="/login" element={<LoginPage />} />
                                    <Route path="/register" element={<RegisterPage />} />
                                    <Route path="/reset-password" element={<ResetPasswordPage />} />

                                    <Route
                                        path="/customer-dashboard"
                                        element={
                                            <ProtectedRoute allowedRoles={['customer', 'admin']}>
                                                <CustomerDashboard />
                                            </ProtectedRoute>
                                        }
                                    />
                                    <Route
                                        path="/farmer-dashboard"
                                        element={
                                            <ProtectedRoute allowedRoles={['farmer', 'admin']}>
                                                <FarmerDashboard />
                                            </ProtectedRoute>
                                        }
                                    />
                                    <Route
                                        path="/delivery-dashboard"
                                        element={
                                            <ProtectedRoute allowedRoles={['delivery', 'admin']}>
                                                <DeliveryDashboard />
                                            </ProtectedRoute>
                                        }
                                    />
                                    <Route
                                        path="/admin-dashboard"
                                        element={
                                            <ProtectedRoute allowedRoles={['admin']}>
                                                <AdminDashboard />
                                            </ProtectedRoute>
                                        }
                                    />

                                    <Route path="*" element={<Navigate to="/" replace />} />
                                </Routes>
                            </Suspense>
                        </CartProvider>
                    </AuthProvider>
                </ToastProvider>
            </LanguageProvider>
        </BrowserRouter>
    );
}
