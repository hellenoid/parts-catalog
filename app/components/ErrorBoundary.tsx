'use client';

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { Box, Typography, Button, Alert, AlertTitle } from '@mui/material';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null
    };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      error,
      errorInfo: null
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({
      error,
      errorInfo
    });
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null
    });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '50vh',
            p: 3,
            backgroundColor: 'background.default'
          }}
        >
          <Alert severity="error" sx={{ maxWidth: 600, width: '100%' }}>
            <AlertTitle>Сталася помилка</AlertTitle>
            <Typography variant="body2" sx={{ mb: 2 }}>
              Сторінка не завантажилася належним чином. Спробуйте оновити сторінку.
            </Typography>
            {this.state.error && (
              <Typography
                variant="caption"
                sx={{
                  fontFamily: 'monospace',
                  color: 'text.secondary',
                  display: 'block',
                  mt: 1,
                  wordBreak: 'break-all',
                  whiteSpace: 'pre-wrap',
                  maxHeight: '30vh',
                  overflow: 'auto'
                }}
              >
                {this.state.error.stack || this.state.error.toString()}
              </Typography>
            )}
          </Alert>
          <Button
            variant="contained"
            onClick={this.handleReset}
            sx={{ mt: 2 }}
          >
            Спробувати знову
          </Button>
          <Button
            variant="outlined"
            onClick={() => window.location.reload()}
            sx={{ mt: 2, ml: 1 }}
          >
            Оновити сторінку
          </Button>
        </Box>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
