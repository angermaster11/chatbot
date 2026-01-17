import { useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MdOutlineEmail, MdOutlinePassword, MdOutlineVisibility, MdOutlineVisibilityOff, MdOutlineWbSunny, MdOutlineNightsStay } from 'react-icons/md';
import './Login.css';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem('darkMode') === 'true';
  });
  
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username || !password) {
      setErrorMsg('Please fill in all fields');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const response = await axios.post('http://localhost:8001/auth/login', {
        email: username,  // Backend expects 'email' field
        password,
      });

      localStorage.setItem('authToken', response.data.token);
      localStorage.setItem('token', response.data.token);
      localStorage.setItem('user', JSON.stringify(response.data.user));
      localStorage.setItem('user_id', response.data.user?.id || '');
      localStorage.setItem('username', response.data.user?.name || username);
      localStorage.setItem('isLoggedIn', 'true');
      localStorage.setItem('darkMode', darkMode);
      navigate('/');
    } catch (error) {
      // Handle error properly - extract string message
      const errDetail = error.response?.data?.detail;
      if (typeof errDetail === 'string') {
        setErrorMsg(errDetail);
      } else if (Array.isArray(errDetail)) {
        // Pydantic validation errors come as array
        setErrorMsg(errDetail.map(e => e.msg || e.message || 'Validation error').join(', '));
      } else if (errDetail && typeof errDetail === 'object') {
        setErrorMsg(errDetail.msg || errDetail.message || 'Login failed');
      } else {
        setErrorMsg(error.message || 'Login failed. Please check your credentials.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`login-container ${darkMode ? 'login-dark' : 'login-light'}`}>
      {/* Theme Toggle */}
      <motion.button
        className={`theme-toggle ${darkMode ? 'theme-dark' : 'theme-light'}`}
        onClick={() => setDarkMode(!darkMode)}
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.95 }}
        title="Toggle Theme"
      >
        {darkMode ? (
          <MdOutlineWbSunny size={22} />
        ) : (
          <MdOutlineNightsStay size={22} />
        )}
      </motion.button>

      <motion.div
        className={`login-card ${darkMode ? 'login-card-dark' : 'login-card-light'}`}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
      >
        {/* Header */}
        <motion.div
          className="login-header"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.5 }}
        >
          <h1 className={`login-title ${darkMode ? 'login-title-dark' : 'login-title-light'}`}>
            COSMO AI
          </h1>
          <p className={`login-subtitle ${darkMode ? 'login-subtitle-dark' : 'login-subtitle-light'}`}>
            Welcome back to your assistant
          </p>
        </motion.div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="login-form">
          {/* Email Input */}
          <motion.div
            className="login-input-group"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3, duration: 0.5 }}
          >
            <label className={`login-label ${darkMode ? 'login-label-dark' : 'login-label-light'}`}>
              Email/Username
            </label>
            <div className={`login-input-wrapper ${darkMode ? 'login-input-wrapper-dark' : 'login-input-wrapper-light'}`}>
              <MdOutlineEmail className="login-input-icon" size={20} />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter your email or username"
                className={`login-input ${darkMode ? 'login-input-dark' : 'login-input-light'}`}
              />
            </div>
          </motion.div>

          {/* Password Input */}
          <motion.div
            className="login-input-group"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.4, duration: 0.5 }}
          >
            <label className={`login-label ${darkMode ? 'login-label-dark' : 'login-label-light'}`}>
              Password
            </label>
            <div className={`login-input-wrapper ${darkMode ? 'login-input-wrapper-dark' : 'login-input-wrapper-light'}`}>
              <MdOutlinePassword className="login-input-icon" size={20} />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className={`login-input ${darkMode ? 'login-input-dark' : 'login-input-light'}`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="login-password-toggle"
              >
                {showPassword ? (
                  <MdOutlineVisibilityOff size={20} />
                ) : (
                  <MdOutlineVisibility size={20} />
                )}
              </button>
            </div>
          </motion.div>

          {/* Error Message */}
          {errorMsg && (
            <motion.div
              className={`login-error ${darkMode ? 'login-error-dark' : 'login-error-light'}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3 }}
            >
              {errorMsg}
            </motion.div>
          )}

          {/* Login Button */}
          <motion.button
            type="submit"
            disabled={loading}
            className={`login-button ${darkMode ? 'login-button-dark' : 'login-button-light'} ${loading ? 'login-button-loading' : ''}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.5 }}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            {loading ? (
              <div className="login-spinner">
                <div className="login-spinner-dot"></div>
              </div>
            ) : (
              'Sign In'
            )}
          </motion.button>
        </form>

        {/* Footer Links */}
        <motion.div
          className="login-footer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6, duration: 0.5 }}
        >
          <a href="#" className={`login-link ${darkMode ? 'login-link-dark' : 'login-link-light'}`}>
            Forgot Password?
          </a>
          <span className={`login-separator ${darkMode ? 'login-separator-dark' : 'login-separator-light'}`}>•</span>
          <a href="#" className={`login-link ${darkMode ? 'login-link-dark' : 'login-link-light'}`}>
            Create Account
          </a>
        </motion.div>
      </motion.div>

      {/* Decorative Elements */}
      <div className={`login-decoration ${darkMode ? 'login-decoration-dark' : 'login-decoration-light'}`}></div>
    </div>
  );
}
