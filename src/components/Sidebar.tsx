import React from 'react';
import {
  Disc3,
  Heart,
  Home,
  Link2,
  ListMusic,
  Plus,
  Radio,
  Search,
  Settings2,
} from 'lucide-react';
import { UserPlaylist } from '../types/music';

export type ActiveView =
  | { type: 'home' }
  | { type: 'search' }
  | { type: 'sources' }
  | { type: 'liked' }
  | { type: 'custom-urls' }
  | { type: 'playlist'; playlistId: string };

interface SidebarProps {
  activeView: ActiveView;
  activeProviderName: string;
  likedCount: number;
  customCount: number;
  playlists: UserPlaylist[];
  onNavigate: (view: ActiveView) => void;
  onCreatePlaylist: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  activeProviderName,
  likedCount,
  customCount,
  playlists,
  onNavigate,
  onCreatePlaylist,
}) => {
  return (
    <aside className="sidebar">
      <div className="sidebar-card brand-card">
        <div className="brand-row">
          <div className="brand-logo">
            <Disc3 size={22} />
          </div>
          <div>
            <div className="brand-name">SoundWave</div>
            <div className="brand-sub">Personal Web Player</div>
          </div>
        </div>

        <nav className="nav-list">
          <button
            type="button"
            className={`nav-item ${activeView.type === 'home' ? 'is-active' : ''}`}
            onClick={() => onNavigate({ type: 'home' })}
          >
            <Home size={20} />
            <span>Home</span>
          </button>
          <button
            type="button"
            className={`nav-item ${activeView.type === 'search' ? 'is-active' : ''}`}
            onClick={() => onNavigate({ type: 'search' })}
          >
            <Search size={20} />
            <span>Search</span>
          </button>
          <button
            type="button"
            className={`nav-item ${activeView.type === 'sources' ? 'is-active' : ''}`}
            onClick={() => onNavigate({ type: 'sources' })}
          >
            <Settings2 size={20} />
            <span>Music Sources</span>
          </button>
        </nav>
      </div>

      <div className="sidebar-card library-card">
        <div className="library-header">
          <div className="library-title">
            <ListMusic size={19} />
            <span>Your Library</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            title="Create new playlist"
            onClick={onCreatePlaylist}
          >
            <Plus size={19} />
          </button>
        </div>

        <div className="library-scroll">
          <button
            type="button"
            className={`library-item ${activeView.type === 'liked' ? 'is-active' : ''}`}
            onClick={() => onNavigate({ type: 'liked' })}
          >
            <div className="lib-cover liked-cover">
              <Heart size={18} fill="white" color="white" />
            </div>
            <div className="lib-meta">
              <div className="lib-name">Liked Songs</div>
              <div className="lib-sub">Playlist · {likedCount} songs</div>
            </div>
          </button>

          <button
            type="button"
            className={`library-item ${activeView.type === 'custom-urls' ? 'is-active' : ''}`}
            onClick={() => onNavigate({ type: 'custom-urls' })}
          >
            <div className="lib-cover url-cover">
              <Link2 size={18} color="white" />
            </div>
            <div className="lib-meta">
              <div className="lib-name">My Online URLs</div>
              <div className="lib-sub">Direct streams · {customCount} songs</div>
            </div>
          </button>

          {playlists.map((pl) => (
            <button
              key={pl.id}
              type="button"
              className={`library-item ${
                activeView.type === 'playlist' && activeView.playlistId === pl.id ? 'is-active' : ''
              }`}
              onClick={() => onNavigate({ type: 'playlist', playlistId: pl.id })}
            >
              <div className="lib-cover playlist-cover">
                {pl.tracks[0]?.artworkUrl ? (
                  <img src={pl.tracks[0].artworkUrl} alt={pl.name} />
                ) : (
                  <ListMusic size={18} color="#b3b3b3" />
                )}
              </div>
              <div className="lib-meta">
                <div className="lib-name">{pl.name}</div>
                <div className="lib-sub">Playlist · {pl.tracks.length} songs</div>
              </div>
            </button>
          ))}
        </div>

        <button
          type="button"
          className="provider-status-pill"
          onClick={() => onNavigate({ type: 'sources' })}
          title="Click to switch online music source"
        >
          <Radio size={14} className="pulse-dot" />
          <span>Source: {activeProviderName}</span>
        </button>
      </div>
    </aside>
  );
};
