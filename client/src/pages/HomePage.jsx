import React from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { ArrowRight, BookOpen, CheckCircle2, Award, Compass } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function HomePage() {
  const { isAuthenticated, user, profileComplete, hasTranscript } = useAuth();

  const getStartedPath = !isAuthenticated
    ? '/register'
    : user?.role === 'admin'
    ? '/admin'
    : user?.role === 'student' && !profileComplete
    ? '/profile'
    : user?.role === 'student' && !hasTranscript
    ? '/transcript'
    : '/dashboard';

  return (
    <div className="page-container">
      <Navbar />

      <main className="content-wrap">
        <section className="hero-section">
          <div className="hero-content">
            <h1 className="hero-title">
              A clearer<br />
              path<br />
              <span className="title-accent">to graduation.</span>
            </h1>

            <p className="hero-subtext">
              Gradpath recommends the courses each student should take next, helping advisors guide
              them toward graduation in the best possible time.
            </p>

            <div>
              <Link
                to={getStartedPath}
                className="btn-primary-pill"
                style={{ fontSize: '15px', padding: '13px 30px' }}
              >
                <span>Get Started</span>
                <ArrowRight size={18} strokeWidth={2.5} />
              </Link>
            </div>
          </div>

          <div className="hero-image-wrapper">
            <img
              src="/advisoradvising.png"
              alt="Academic advisor counseling student"
              className="hero-image"
              onError={(e) => {
                // Fallback to advising2.png if needed
                e.target.onerror = null;
                e.target.src = '/advising2.png';
              }}
            />
          </div>
        </section>

        {/* Feature Highlights Grid */}
        <section style={{ padding: '40px 0 80px 0' }}>
          <div style={{ textAlign: 'center', marginBottom: '40px' }}>
            <h2 style={{ fontSize: '28px', fontWeight: 800, color: '#1a4731', marginBottom: '12px' }}>
              Intelligent Academic Pathway Engine
            </h2>
            <p style={{ color: '#4b5563', maxWidth: '600px', margin: '0 auto', fontSize: '15px' }}>
              Built to optimize student course schedules from their current standing until graduation.
            </p>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '24px',
          }}>
            <div style={{
              background: '#ffffff',
              padding: '28px',
              borderRadius: '16px',
              border: '1px solid #e5ede8',
              boxShadow: '0 4px 6px rgba(0,0,0,0.02)'
            }}>
              <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#eaf4ee', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px', color: '#1a4731' }}>
                <Award size={22} />
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#111827', marginBottom: '8px' }}>
                5-Point Scoring System
              </h3>
              <p style={{ fontSize: '14px', color: '#4b5563', lineHeight: 1.6 }}>
                Courses are ranked out of 5.0 points: up to 1.5 points for student subject preferences and 3.5 points based on historical subject GPA.
              </p>
            </div>

            <div style={{
              background: '#ffffff',
              padding: '28px',
              borderRadius: '16px',
              border: '1px solid #e5ede8',
              boxShadow: '0 4px 6px rgba(0,0,0,0.02)'
            }}>
              <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#fdf2eb', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px', color: '#d66838' }}>
                <Compass size={22} />
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#111827', marginBottom: '8px' }}>
                Automated Electives Fulfillment
              </h3>
              <p style={{ fontSize: '14px', color: '#4b5563', lineHeight: 1.6 }}>
                Recommends courses across other majors in your degree to fulfill your 4 required electives seamlessly before your nominal graduation semester.
              </p>
            </div>

            <div style={{
              background: '#ffffff',
              padding: '28px',
              borderRadius: '16px',
              border: '1px solid #e5ede8',
              boxShadow: '0 4px 6px rgba(0,0,0,0.02)'
            }}>
              <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#eaf4ee', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px', color: '#1a4731' }}>
                <CheckCircle2 size={22} />
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#111827', marginBottom: '8px' }}>
                Strict Prerequisites & Credit Limits
              </h3>
              <p style={{ fontSize: '14px', color: '#4b5563', lineHeight: 1.6 }}>
                Enforces institute semester credit hour limits (regular and summer) and simulates prerequisite clearance semester-by-semester.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

