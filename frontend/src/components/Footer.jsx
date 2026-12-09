import { Link } from 'react-router-dom';

export default function Footer() {
    return (
        <footer className="site-footer">
            <div className="container">
                <div className="footer-grid">
                    <div>
                        <h4>chirofreshdelivery</h4>
                        <p style={{ fontSize: '0.88rem', color: '#cde8d5' }}>
                            Academic Final-Year Computer Science Project — Oda Bultum University,
                            College of Natural and Computational Science, Department of Computer Science, Chiro City, Ethiopia.
                        </p>
                    </div>
                    <div>
                        <h4>Marketplace</h4>
                        <ul>
                            <li><Link to="/products">All Fresh Produce</Link></li>
                            <li><Link to="/cart">Shopping Cart</Link></li>
                            <li><Link to="/checkout">Checkout</Link></li>
                        </ul>
                    </div>
                    <div>
                        <h4>Portals</h4>
                        <ul>
                            <li><Link to="/login">Sign In</Link></li>
                            <li><Link to="/register?role=customer">Customer Registration</Link></li>
                            <li><Link to="/register?role=farmer">Farmer Registration</Link></li>
                            <li><Link to="/register?role=delivery">Delivery Personnel</Link></li>
                        </ul>
                    </div>
                    <div>
                        <h4>Payment Mode</h4>
                        <p style={{ fontSize: '0.84rem', color: '#cde8d5' }}>
                            Cash on Delivery &amp; Chapa/Telebirr/CBE Birr Sandbox (Test Mode Only).
                        </p>
                    </div>
                </div>
                <div className="footer-bottom">
                    <span>© 2026 Oda Bultum University — Department of Computer Science</span>
                    <span>Chiro City, West Hararghe, Ethiopia</span>
                </div>
            </div>
        </footer>
    );
}
